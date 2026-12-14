package kr.openbot.room;

import android.app.*;
import android.content.*;
import android.os.*;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import java.util.*;
import java.util.concurrent.*;

public final class ReplyService extends NotificationListenerService {
    private SharedPreferences prefs, members;
    private final Handler main=new Handler(Looper.getMainLooper());
    private final ExecutorService io=Executors.newSingleThreadExecutor();
    private long epoch=-1, since, lastLookup, lastSent, connectedAt;
    private int queued;
    private boolean busy;
    private int received, submitted;
    private String room="", shortcut="";
    private Incoming.Filter filter;
    private Core core;
    static volatile boolean connected;

    @Override public void onListenerConnected(){
        prefs=getSharedPreferences(Main.PREF,0);
        connectedAt=System.currentTimeMillis();
        connected=true;
        epoch=-1;
    }
    @Override public void onListenerDisconnected(){connected=false;epoch=-1;}
    @Override public void onDestroy(){
        connected=false;epoch=-1;main.removeCallbacksAndMessages(null);io.shutdownNow();super.onDestroy();
    }
    private boolean running(){
        return connected&&prefs!=null&&prefs.getBoolean("background",false)&&prefs.getBoolean("enabled",false);
    }
    private boolean live(long token){
        return running()&&epoch==token&&prefs.getLong("epoch",-2)==token&&prefs.getBoolean("live",false);
    }
    private void init(long now){
        epoch=prefs.getLong("epoch",-2);
        since=Math.max(prefs.getLong("since",now),connectedAt);
        room=prefs.getString("room","");
        members=RoomService.memberData(this,room);
        shortcut=members.getString("shortcut","");
        received=submitted=0;lastLookup=lastSent=0;
        core=new Core(new Core.Storage(){
            public String read(String k,String d){return members.getString(k,d);}
            public void put(String k,String value){members.edit().putString(k,value).apply();}
        });
        filter=new Incoming.Filter();
    }
    private void status(String text){
        prefs.edit().putString("status",text).putString("stats","이번 연결 수신 "+received+"건 · 답장 요청 "+submitted+"건").apply();
    }
    private static Notification.Action findReply(Notification n){
        ArrayList<Notification.Action> actions=new ArrayList<>();
        if(n.actions!=null)Collections.addAll(actions,n.actions);
        if(n.extras.containsKey("android.wearable.EXTENSIONS"))actions.addAll(new Notification.WearableExtender(n).getActions());
        Notification.Action best=null;
        for(Notification.Action a:actions){
            if(a==null||a.actionIntent==null||!RoomService.PKG.equals(a.actionIntent.getCreatorPackage()))continue;
            if(Build.VERSION.SDK_INT>=31&&(a.actionIntent.isImmutable()||a.isAuthenticationRequired()))continue;
            if(input(a)==null)continue;
            if(a.getSemanticAction()==Notification.Action.SEMANTIC_ACTION_REPLY)return a;
            if(Incoming.clean(a.title).matches("(?i).*(답장|회신|reply).*"))best=a;
        }
        return best;
    }
    private static RemoteInput input(Notification.Action a){
        RemoteInput[] fields=a.getRemoteInputs();
        if(fields!=null)for(RemoteInput f:fields)if(f!=null&&f.getAllowFreeFormInput())return f;
        return null;
    }
    @SuppressWarnings("deprecation")
    private List<Incoming> messages(Notification n,long posted,boolean group){
        Bundle b=n.extras;
        String conversation=Incoming.clean(b.getCharSequence(Notification.EXTRA_CONVERSATION_TITLE));
        String sub=Incoming.clean(b.getCharSequence(Notification.EXTRA_SUB_TEXT));
        String title=Incoming.clean(b.getCharSequence(Notification.EXTRA_TITLE));
        ArrayList<Incoming> found=new ArrayList<>();
        if(!Incoming.matches(room,conversation,sub,title))return found;
        Parcelable[] bundle=b.getParcelableArray(Notification.EXTRA_MESSAGES);
        if(bundle!=null&&bundle.length>0){
            if(conversation.isEmpty()&&sub.isEmpty()&&!group)return found;
            for(int i=Math.max(0,bundle.length-20);i<bundle.length;i++){
                if(!(bundle[i] instanceof Bundle))continue;
                Bundle item=(Bundle)bundle[i];
                Person person=item.getParcelable("sender_person");
                String sender=Incoming.clean(person!=null?person.getName():item.getCharSequence("sender"));
                long time=item.getLong("time",0);
                if(time<=0&&i!=bundle.length-1)continue;
                Incoming m=Incoming.safe(sender,Incoming.clean(item.getCharSequence("text")),time>0?time:posted);
                if(m!=null)found.add(m);
            }
        }else{
            if(group&&conversation.isEmpty()&&sub.isEmpty()&&title.equals(room))conversation=title;
            Incoming m=Incoming.plain(room,conversation,sub,title,Incoming.clean(b.getCharSequence(Notification.EXTRA_TEXT)),posted);
            if(m!=null)found.add(m);
        }
        return found;
    }
    @Override public void onNotificationPosted(StatusBarNotification sbn){
        if(!running()||sbn==null||!RoomService.PKG.equals(sbn.getPackageName())||
            !android.os.Process.myUserHandle().equals(sbn.getUser()))return;
        try{process(sbn);}catch(RuntimeException e){status("알림 형식을 확인하지 못했습니다. 카톡 알림 미리보기를 확인하세요.");}
    }
    private void process(StatusBarNotification sbn){
        Notification n=sbn.getNotification();
        if(n==null||n.extras==null||(n.flags&(Notification.FLAG_GROUP_SUMMARY|Notification.FLAG_ONGOING_EVENT))!=0)return;
        long now=System.currentTimeMillis();
        if(epoch!=prefs.getLong("epoch",-2))init(now);
        if(room.isEmpty())return;
        String id=Incoming.clean(n.getShortcutId());
        List<Incoming> items=messages(n,sbn.getPostTime(),n.extras.getBoolean(Notification.EXTRA_IS_GROUP_CONVERSATION,false));
        if(items.isEmpty()){
            if(!live(epoch)&&Incoming.matches(room,Incoming.clean(n.extras.getCharSequence(Notification.EXTRA_CONVERSATION_TITLE)),
                Incoming.clean(n.extras.getCharSequence(Notification.EXTRA_SUB_TEXT)),Incoming.clean(n.extras.getCharSequence(Notification.EXTRA_TITLE))))
                status("방 일치 · 발신자와 메시지 미리보기를 확인할 수 없습니다.");
            return;
        }
        if(!shortcut.isEmpty()&&!shortcut.equals(id)){status("이름이 같지만 대화 ID가 달라 건너뛰었습니다.");return;}
        Notification.Action action=findReply(n);
        List<String> lines=new ArrayList<>();
        String query=null;
        boolean fresh=false;
        for(Incoming m:items){
            if(!filter.take(m,now,since))continue;
            fresh=true;received++;
            if(!live(epoch))continue;
            if(shortcut.isEmpty()&&!id.isEmpty()){shortcut=id;members.edit().putString("shortcut",id).apply();}
            if(core.blocked(m.author))continue;
            String notice=prefs.getString("notice",Core.NOTICE),rules=prefs.getString("rules",Core.RULES);
            String text=core.accept(new Core.Row("chat",m.author,m.text,""),m.time,"",notice,rules,prefs.getString("words",""));
            if(m.text.equals("!내정보")&&text.contains("관측 입장"))
                text=m.author+" · 경고 "+core.number("w:"+m.author)+"회 · 알림 모드에서는 입장 미집계";
            if(!text.isEmpty())lines.add(text);
            if(core.blocked(m.author))continue;
            String map=Core.rankName(m.text);
            if(!map.isEmpty()||m.text.equals("!리더보드"))query=map;
            if(prefs.getBoolean("hello",false)&&action!=null&&core.number("hello:"+m.author)==0&&!m.text.startsWith("!")&&text.isEmpty()){
                if(core.number("j:"+m.author)==0)
                    lines.add(m.author+" 님, 반가워요!\n📢 "+notice+"\n📋 "+rules);
                core.store.put("hello:"+m.author,"1");
            }
        }
        if(!fresh)return;
        if(action==null){status("수신됨 · 사용 가능한 바로 답장 버튼이 없습니다.");return;}
        if(!live(epoch)){status("검사 성공 · 방과 바로 답장 버튼을 확인했습니다.");return;}
        status("알림 수신 · 바로 답장 가능");
        if(!lines.isEmpty())send(action,epoch,String.join("\n",lines),now);
        if(query!=null&&!busy&&now-lastLookup>=2500){
            final String level=query;
            final long token=epoch;
            final List<Core.Record> rows=new ArrayList<>();
            if(level.isEmpty()){
                for(Map.Entry<String,?> e:members.getAll().entrySet())if(e.getKey().startsWith("level:"))
                    rows.add(new Core.Record(e.getKey().substring(6),String.valueOf(e.getValue())));
            }
            lastLookup=now;busy=true;
            io.execute(()->{
                String answer;
                try{answer=RoomService.resolve(level,rows);}catch(RuntimeException e){answer="순위 조회 실패";}
                final String result=answer;
                main.post(()->{busy=false;send(action,token,result,now);});
            });
        }
    }
    private void send(Notification.Action a,long token,String text,long requested){
        if(!live(token)||text.trim().isEmpty()||System.currentTimeMillis()-requested>30000)return;
        long elapsed=SystemClock.elapsedRealtime();
        if(lastSent!=0&&elapsed-lastSent<800){
            if(queued>=4){status("답장 대기 한도 초과 · 추가 발송 생략");return;}
            queued++;
            main.postDelayed(()->{queued--;send(a,token,text,requested);},820-(elapsed-lastSent));return;
        }
        try{
            RemoteInput field=input(a);
            if(field==null)return;
            Intent intent=new Intent();
            Bundle result=new Bundle();
            String reply=Core.PREFIX+text;
            result.putCharSequence(field.getResultKey(),reply.substring(0,Math.min(reply.length(),950)));
            RemoteInput.addResultsToIntent(new RemoteInput[]{field},intent,result);
            a.actionIntent.send(this,0,intent);
            lastSent=elapsed;submitted++;
            status("카톡에 답장을 요청했습니다. 시험방에서 수신을 확인하세요.");
        }catch(PendingIntent.CanceledException|RuntimeException e){status("답장 동작 만료 또는 거부 · 다음 알림을 기다립니다.");}
    }
}
