package kr.openbot.room;

import android.accessibilityservice.AccessibilityService;
import android.content.*;
import android.graphics.Rect;
import android.os.*;
import android.view.accessibility.*;
import android.view.accessibility.AccessibilityNodeInfo;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.*;
import java.util.concurrent.*;
import org.json.JSONObject;

public class RoomService extends AccessibilityService {
    static final String PKG="com.kakao.talk";
    final Handler handler=new Handler(Looper.getMainLooper());
    final ExecutorService worker=Executors.newSingleThreadExecutor();
    final ArrayDeque<String> out=new ArrayDeque<>();
    final List<String> previous=new ArrayList<>();
    final Runnable refresh=()->scanSafe();
    SharedPreferences settings;
    Core core;
    String room="",draft="",target="";
    long generation,deadline,nextSend;
    int window=-1,observed=0,joins=0,sent=0,stage=0;
    boolean loaded=false,scheduled=false;
    long lastRank;
    boolean lookupBusy;
    int session;

    static SharedPreferences memberData(Context c,String room){
        String key=android.util.Base64.encodeToString(room.getBytes(StandardCharsets.UTF_8),10);
        return c.getSharedPreferences("room_"+key,0);
    }
    protected void onServiceConnected(){
        settings=getSharedPreferences(Main.PREF,0);
        if(!settings.getBoolean("background",false))settings.edit().putBoolean("enabled",false).putString("status","선택한 모드로 시작하세요.").apply();
        Main.connected=true;
    }
    public void onInterrupt(){stop();}
    public void onDestroy(){stop();Main.connected=false;worker.shutdownNow();super.onDestroy();}
    void stop(){
        if(settings!=null&&!settings.getBoolean("background",false))settings.edit().putBoolean("enabled",false).apply();
        handler.removeCallbacksAndMessages(null);clearSession();
    }
    void clearSession(){
        if(window!=-1)session++;
        stage=0;window=-1;draft="";target="";out.clear();previous.clear();loaded=false;
    }
    boolean active(){
        return settings!=null&&!settings.getBoolean("background",false)&&settings.getBoolean("enabled",false)&&generation==settings.getLong("epoch",-1);
    }
    boolean live(){return active()&&settings.getBoolean("live",false);}
    void status(String s){
        settings.edit().putString("status",s).putString("stats","새 입장 "+joins+"  ·  수신 "+observed+"  ·  전송 버튼 실행 "+sent).apply();
    }
    void init(){
        generation=settings.getLong("epoch",-1);
        clearSession();observed=joins=sent=0;
        room=settings.getString("room",""); final SharedPreferences data=memberData(this,room);
        core=new Core(new Core.Storage(){
            public String read(String k,String def){return data.getString(k,def);}
            public void put(String k,String v){data.edit().putString(k,v).apply();}
        });
    }
    public void onAccessibilityEvent(AccessibilityEvent event){
        if(settings==null||settings.getBoolean("background",false)||!settings.getBoolean("enabled",false))return;
        if(!active() || core==null)init();
        if(event.getEventType()==AccessibilityEvent.TYPE_VIEW_SCROLLED && event.getFromIndex()>=0 &&
           event.getItemCount()>0 && event.getToIndex()>=0 && event.getToIndex()<event.getItemCount()-1){
            loaded=false;previous.clear();
        }
        if(!scheduled){
            handler.removeCallbacks(refresh);scheduled=true;handler.postDelayed(refresh,180);
        }
    }
    static String str(CharSequence s){return s==null?"":s.toString().trim();}
    static String label(AccessibilityNodeInfo v){
        String s=str(v.getText());return s.isEmpty()?str(v.getContentDescription()):s;
    }
    static String viewId(AccessibilityNodeInfo n){
        String s=str(n.getViewIdResourceName());return s.substring(s.lastIndexOf('/')+1).toLowerCase(Locale.ROOT);
    }
    static Rect bounds(AccessibilityNodeInfo n){Rect r=new Rect();n.getBoundsInScreen(r);return r;}
    static void walk(AccessibilityNodeInfo n,List<AccessibilityNodeInfo> a,int depth){
        if(n==null||depth>28||a.size()>=600||!PKG.equals(str(n.getPackageName()))||n.isPassword())return;
        if(n.isVisibleToUser())a.add(n);
        for(int i=0;i<n.getChildCount()&&i<140;i++)walk(n.getChild(i),a,depth+1);
    }
    static List<AccessibilityNodeInfo> nodes(AccessibilityNodeInfo root){
        List<AccessibilityNodeInfo> a=new ArrayList<>();walk(root,a,0);return a;
    }
    static boolean isList(AccessibilityNodeInfo v){
        String c=str(v.getClassName());
        return c.endsWith("RecyclerView")||c.endsWith("ListView")||v.getCollectionInfo()!=null;
    }
    static class Screen {
        AccessibilityNodeInfo input,list,send;
        boolean title;
        List<AccessibilityNodeInfo> all;
        int id;
        Screen(AccessibilityNodeInfo root,String room){
            id=root.getWindowId();all=nodes(root);Rect area=bounds(root);
            int max=0,inputs=0;
            for(AccessibilityNodeInfo v:all){
                Rect r=bounds(v);String s=label(v);
                if(!room.isEmpty()&&r.centerY()<area.top+area.height()/5&&!v.isEditable()&&
                  (s.equals(room)||s.matches(java.util.regex.Pattern.quote(room)+"(?:\\s+|\\s*\\()\\d+\\)?"))){
                    boolean inside=false;
                    AccessibilityNodeInfo par=v.getParent();
                    for(int i=0;i<18&&par!=null;i++,par=par.getParent())if(isList(par)){inside=true;break;}
                    if(!inside)title=true;
                }
                if(v.isEditable()&&r.centerY()>area.centerY()&&!v.isPassword()){input=v;inputs++;}
                if(isList(v)&&r.width()>area.width()/2 &&r.height()>max){list=v;max=r.height();}
                if(r.centerY()>area.centerY()&&r.centerX()>area.centerX()&&v.isClickable()&&v.isEnabled()
                   &&(s.matches("전송|보내기|메시지 전송|메시지 보내기|Send")||viewId(v).matches("btn_send|send_button|send_btn|button_send")))send=v;
            }
            if(inputs!=1)input=null;
            if(send!=null&&input!=null&&Math.abs(bounds(send).centerY()-bounds(input).centerY())>bounds(input).height()+bounds(send).height())send=null;
        }
        boolean chat(){return title&&input!=null&&list!=null;}
    }

    static class Visible {
        Core.Row row;
        AccessibilityNodeInfo link;
        Visible(Core.Row r,AccessibilityNodeInfo v){row=r;link=v;}
    }
    static Visible parse(AccessibilityNodeInfo root,String lastAuthor,int mid){
        List<AccessibilityNodeInfo> a=nodes(root);
        if(a.isEmpty())return null;
        String who="",body="",stamp="",only="";
        boolean systemLabel=false;
        int texts=0;
        boolean own=false,profile=false;
        AccessibilityNodeInfo link=null;
        for(AccessibilityNodeInfo n:a){
            String l=label(n), id=viewId(n);
            if(id.matches(".*(profile|avatar).*"))profile=true;
            if(id.matches(".*(system|notice|join|feed|entry|enter).*"))systemLabel=true;
            if(l.isEmpty())continue;
            if(l.matches("(?:오전 |오후 |AM |PM )?\\d{1,2}:\\d{2}")){stamp=l;continue;}
            if(id.matches("(.*_)?(nickname|nick_name|author|user_name|name|sender|profile_name|sender_name|chat_name)")&&l.length()<=40)who=l;
            if(l.endsWith("님의 프로필")&&l.length()<48)who=l.substring(0,l.length()-6).trim();
            if(!str(n.getText()).isEmpty()&&!n.isEditable()){
                only=l;texts++;
                if(l.startsWith(Core.PREFIX))return null;
                if(id.matches("(.*_)?(message|message_text|chat_text|msg|bubble_text|chat_message|message_content|msg_text)")&&!id.contains("system")){
                    body=l;
                    Rect r=bounds(n);
                    own=r.left>mid || (r.centerX()>mid && who.isEmpty() && !profile);
                }
            }
            if(n.isClickable()&&n.isEnabled()&&Core.system(l)!=null)link=n;
        }
        if(texts==1 && who.isEmpty() && (body.isEmpty()||systemLabel) && !profile && stamp.isEmpty()){
            Core.Row m=Core.system(only);
            if(m!=null){
                if(link==null&&root.isClickable()&&root.isEnabled()&&label(root).equals(only))link=root;
                if(!systemLabel)link=null;
                return new Visible(m,link);
            }
        }
        if(own){
            if(body.equals("!공지")||body.equals("!규칙")||body.equals("!도움말")||
                body.equals("!리더보드")||!Core.rankName(body).isEmpty())
                return new Visible(new Core.Row("self","",body,stamp),null);
            return null;
        }
        if(body.isEmpty()&&!who.isEmpty()&&texts>=1&&!only.equals(who))body=only;
        if(body.isEmpty()||body.startsWith(Core.PREFIX))return null;
        if(who.isEmpty())who=lastAuthor;
        if(who.isEmpty()||who.length()>40||who.contains("\n"))return null;
        return new Visible(new Core.Row("chat",who,body,stamp),null);
    }
    void scanSafe(){
        scheduled=false;
        if(!active())return;
        try{scan();}catch(RuntimeException ex){clearSession();status("화면 구조 변경 · 재인식 대기 ("+ex.getClass().getSimpleName()+")");}
        if(active()){handler.removeCallbacks(refresh);handler.postDelayed(refresh,stage!=0||!draft.isEmpty()?330:1150);}
    }
    void scan(){
        long now=SystemClock.elapsedRealtime();
        android.app.KeyguardManager lock=(android.app.KeyguardManager)getSystemService(KEYGUARD_SERVICE);
        AccessibilityNodeInfo root=getRootInActiveWindow();
        if(lock.isKeyguardLocked()||root==null||!PKG.equals(str(root.getPackageName()))){clearSession();return;}
        Screen s=new Screen(root,room);
        if(stage!=0){profile(s,now);return;}
        if(!s.chat()){
            boolean hadSession=loaded;
            clearSession();
            if(hadSession)return;
            status(!s.title?"대상 방 제목을 찾지 못했습니다.":s.list==null?"대화 목록이 보이지 않습니다.":"입력창을 확인할 수 없습니다.");
            return;
        }
        if(window!=s.id){clearSession();window=s.id;}
        if(!draft.isEmpty()){finishSend(s,now);return;}
        List<Visible> rows=new ArrayList<>();List<String> ids=new ArrayList<>();
        String last="";
        int mid=bounds(s.list).centerX();
        for(int i=0;i<s.list.getChildCount()&&i<120;i++){
            AccessibilityNodeInfo child=s.list.getChild(i);
            if(child==null||!child.isVisibleToUser())continue;
            Visible v=parse(child,last,mid);
            if(v==null){
                last="";
                StringBuilder signature=new StringBuilder();
                for(AccessibilityNodeInfo item:nodes(child))signature.append(label(item)).append('|');
                rows.add(null);ids.add("skip:"+signature.toString().hashCode());
            }else{
                last=v.row.kind.equals("chat")?v.row.name:"";
                rows.add(v);ids.add(v.row.signature);
            }
        }
        if(ids.isEmpty())return;
        int start=loaded?Core.firstNew(previous,ids):ids.size();
        if(!loaded)status("방 일치 · 화면 "+ids.size()+"행 중 "+(rows.size()-Collections.frequency(rows,null))+"행 인식. 새 메시지 대기");
        loaded=true;previous.clear();previous.addAll(ids);
        Visible inspect=null;
        for(int i=start;i<rows.size();i++){
            Visible v=rows.get(i);if(v==null)continue;
            Core.Row r=v.row;
            if(r.kind.equals("join"))joins++;
            else if(!r.kind.equals("leave"))observed++;
            status("새 항목 인식 · "+(r.kind.equals("join")?"입장":r.kind.equals("leave")?"퇴장":"대화"));
            if(!live())continue;
            SimpleDateFormat fmt=new SimpleDateFormat("yyyy.MM.dd HH:mm:ss",Locale.KOREA);
            fmt.setTimeZone(TimeZone.getTimeZone("Asia/Seoul"));
            String reply=core.accept(r,now,fmt.format(new Date()),settings.getString("notice",Core.NOTICE),
                settings.getString("rules",Core.RULES),settings.getString("words",""));
            if(!reply.isEmpty())enqueue(reply);
            else if(r.kind.equals("self")||(r.kind.equals("chat")&&!core.blocked(r.name))){
                String level=Core.rankName(r.body);
                if((!level.isEmpty()||r.body.equals("!리더보드"))&&!lookupBusy&&now-lastRank>=2500){
                    lastRank=now;lookup(level);
                }
            }
            if(r.kind.equals("join")&&settings.getBoolean("kick",false)){
                if(v.link!=null)inspect=v;
                else status("입장 확인 · 프로필 링크가 없어 내보내기 보류");
            }
        }
        if(inspect!=null&&live()&&inspect.link.refresh()&&inspect.link.getWindowId()==window&&
            Core.system(label(inspect.link))!=null&&Core.system(label(inspect.link)).name.equals(inspect.row.name)&&
            Core.system(label(inspect.link)).kind.equals("join")&&inspect.link.performAction(AccessibilityNodeInfo.ACTION_CLICK)){
            target=inspect.row.name;stage=1;deadline=now+4000;return;
        }
        if(!live()||out.isEmpty()||now<nextSend)return;
        if(!str(s.input.getText()).isEmpty()&&!s.input.isShowingHintText()){
            out.clear();status("작성 중인 메시지 보호 · 발송 취소");return;
        }
        String next=out.removeFirst();
        Bundle b=new Bundle();b.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE,next);
        if(s.input.refresh()&&(s.input.isShowingHintText()||str(s.input.getText()).isEmpty())&&s.input.getWindowId()==window&&s.input.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT,b)){
            draft=next;deadline=now+2300;
        }else status("입력창에 쓸 수 없습니다.");
    }
    void enqueue(String text){
        if(out.size()<5)out.addLast(Core.PREFIX+text.trim());
    }
    void finishSend(Screen s,long now){
        if(!live()||s.id!=window||now>deadline||!draft.equals(str(s.input.getText()))){
            draft="";status("입력 내용 변경 · 발송 취소");return;
        }
        if(s.send!=null&&s.send.refresh()&&s.send.getWindowId()==window&&s.input.refresh()&&draft.equals(str(s.input.getText()))){
            draft="";nextSend=now+1250;
            if(s.send.performAction(AccessibilityNodeInfo.ACTION_CLICK)){sent++;status("전송 버튼 실행");}
            else status("전송 버튼 실행 실패");
        }else if(now>deadline){
            draft="";out.clear();status("전송 버튼 미확인 · 입력창 확인 필요");
        }
    }
    void profile(Screen s,long now){
        if(!live()||!settings.getBoolean("kick",false)||now>deadline){
            stage=0;target="";status("프로필 판정 보류 · 자동 조작 중지");return;
        }
        if(s.chat()||s.input!=null||s.list!=null)return;
        ArrayList<String> labels=new ArrayList<>();
        AccessibilityNodeInfo kick=null,ok=null;
        int kicks=0,confirmations=0;
        boolean confirmed=false;
        for(AccessibilityNodeInfo n:s.all){
            String l=label(n);labels.add(l);
            if(Core.confirms(l,target))confirmed=true;
            if(!n.isClickable()||!n.isEnabled()||n.isEditable())continue;
            if(l.equals("내보내기")){kick=n;kicks++;}
            if(l.equals("내보내기")||l.equals("확인")){ok=n;confirmations++;}
        }
        if(stage==1 && Core.basic(labels,target)&&kicks==1&&kick.refresh()&&label(kick).equals("내보내기")){
            if(kick.performAction(AccessibilityNodeInfo.ACTION_CLICK)){stage=2;deadline=now+2600;}
        }else if(stage==2&&confirmed&&confirmations==1&&ok.refresh()&&label(ok).matches("내보내기|확인")){
            stage=0;target="";out.clear();
            status(ok.performAction(AccessibilityNodeInfo.ACTION_CLICK)?"내보내기 확인 버튼 실행 · 결과 확인 필요":"확인 버튼 실행 실패");
        }else if(stage==1&&labels.contains(target)&&!Core.basic(labels,target)&&labels.size()>2&&kicks==1){
            stage=0;target="";
            if(live())performGlobalAction(GLOBAL_ACTION_BACK);
            status("오픈프로필 또는 유형 미확인 · 유지");
        }
    }
    static int rank(String name){
        HttpURLConnection conn=null;
        try{
            String url="https://openbot-69jt.onrender.com/api/level?name="+URLEncoder.encode(name,"UTF-8");
            conn=(HttpURLConnection)URI.create(url).toURL().openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(4500);conn.setReadTimeout(8000);
            try(BufferedReader reader=new BufferedReader(new InputStreamReader(conn.getInputStream(),StandardCharsets.UTF_8))){
                return new JSONObject(reader.readLine()).optInt("rank",0);
            }
        }catch(Exception ignored){return 0;}finally{if(conn!=null)conn.disconnect();}
    }
    void lookup(String name){
        final long epoch=generation;
        final int original=session;
        final List<Core.Record> rows=new ArrayList<>();
        if(name.isEmpty()){
            for(Map.Entry<String,?> e:memberData(this,room).getAll().entrySet()){
                if(e.getKey().startsWith("level:"))rows.add(new Core.Record(e.getKey().substring(6),String.valueOf(e.getValue())));
            }
        }
        lookupBusy=true;
        worker.execute(()->{
            final String answer=resolve(name,rows);
            handler.post(()->{lookupBusy=false;if(live()&&epoch==generation&&original==session)enqueue(answer);});
        });
    }
    static String resolve(String name,List<Core.Record> rows){
            final String answer;
            if(name.isEmpty()){
                Map<String,Integer> ranks=new HashMap<>();
                long end=SystemClock.elapsedRealtime()+12000;
                for(Core.Record row:rows){
                    if(!ranks.containsKey(row.level)&&SystemClock.elapsedRealtime()<end&&ranks.size()<20)
                        ranks.put(row.level,rank(row.level));
                    row.rank=ranks.getOrDefault(row.level,0);
                }
                answer=Core.board(rows);
            }else{
                int r=rank(name);answer=name+" · "+(r>0?"#"+r:"순위 미확인");
            }
            return answer;
    }
}
