import pathlib,os,subprocess
import tempfile
tmp=tempfile.TemporaryDirectory()
root=pathlib.Path(tmp.name)
os.chdir(pathlib.Path(__file__).resolve().parents[2])
path=root/"src"
path.mkdir(exist_ok=True)
def make(name,code):
 pkg,cl=name.rsplit('.',1)
 f=path/(cl+".java")
 f.write_text("package "+pkg+";\n"+code)
make("android.content.Context",'''import java.util.*;
public class Context {
 public static final String KEYGUARD_SERVICE="key";
 Map<String,SharedPreferences> store=new HashMap<>();
 public SharedPreferences getSharedPreferences(String k,int i){return store.computeIfAbsent(k,x->new SharedPreferences());}
 public Object getSystemService(String s){return new android.app.KeyguardManager();}
}''')
make("android.content.SharedPreferences",'''import java.util.*;
public class SharedPreferences {
 Map<String,Object> m=new HashMap<>();
 public SharedPreferences edit(){return this;}
 public void apply(){}
 public boolean getBoolean(String k,boolean v){return (boolean)m.getOrDefault(k,v);}
 public long getLong(String k,long v){return (long)m.getOrDefault(k,v);}
 public String getString(String k,String v){return (String)m.getOrDefault(k,v);}
 public SharedPreferences putString(String k,String v){m.put(k,v);return this;}
 public SharedPreferences putLong(String k,long v){m.put(k,v);return this;}
 public SharedPreferences putBoolean(String k,boolean v){m.put(k,v);return this;}
 public Map<String,?> getAll(){return m;}
}''')
make("android.app.KeyguardManager","public class KeyguardManager {public boolean isKeyguardLocked(){return false;}}")
make("android.util.Base64","public class Base64 {public static String encodeToString(byte[] b,int i){return new String(b);}}")
make("android.os.Bundle","public class Bundle implements Parcelable {public String text; public java.util.Map<String,Object> m=new java.util.HashMap<>(); public void putCharSequence(String k,String v){text=v;m.put(k,v);} public String getCharSequence(String k){return (String)m.get(k);} public boolean containsKey(String k){return m.containsKey(k);}public Parcelable[] getParcelableArray(String k){return (Parcelable[])m.get(k);}public android.app.Person getParcelable(String k){return (android.app.Person)m.get(k);}public long getLong(String k,long d){return (long)m.getOrDefault(k,d);}public boolean getBoolean(String k,boolean d){return (boolean)m.getOrDefault(k,d);}}")
make("android.os.Looper","public class Looper {public static Looper getMainLooper(){return new Looper();}}")
make("android.os.Handler","public class Handler {public Handler(Looper l){}public void removeCallbacksAndMessages(Object o){}public void removeCallbacks(Runnable r){}public void postDelayed(Runnable r,long d){}public void post(Runnable r){r.run();}}")
make("android.os.SystemClock","public class SystemClock {public static long now=5000;public static long elapsedRealtime(){return now;}}")
make("android.view.accessibility.AccessibilityEvent","public class AccessibilityEvent {public static final int TYPE_VIEW_SCROLLED=1;public int getEventType(){return 0;}public int getFromIndex(){return 1;}public int getToIndex(){return 2;}public int getItemCount(){return 3;}}")
make("android.graphics.Rect","public class Rect {public int left,top,right,bottom;public int width(){return right-left;}public int height(){return bottom-top;}public int centerX(){return (right+left)/2;}public int centerY(){return (top+bottom)/2;}}")
make("android.view.accessibility.AccessibilityNodeInfo",'''import android.graphics.Rect;import android.os.Bundle;import java.util.*;
public class AccessibilityNodeInfo {
 public static int ACTION_CLICK=1,ACTION_SET_TEXT=2;
 public static String ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE="txt";
 public String text,id,cls="TextView"; public int top,left=0,w=1080,h=80,clicks;
 public boolean editable,clickable;
 AccessibilityNodeInfo parent;
 public List<AccessibilityNodeInfo> children=new ArrayList<>();
 public AccessibilityNodeInfo(String id,String t,int y){this.id=id;text=t;top=y;}
 public AccessibilityNodeInfo add(AccessibilityNodeInfo c){children.add(c);c.parent=this;return c;}
 public boolean isVisibleToUser(){return true;}public boolean isPassword(){return false;}
 public String getPackageName(){return "com.kakao.talk";} public String getViewIdResourceName(){return id;}
 public String getText(){return text;} public String getContentDescription(){return "";}
 public boolean isEditable(){return editable;} public boolean isClickable(){return clickable;}
 public boolean isShowingHintText(){return false;}public boolean isEnabled(){return true;}
 public Object getCollectionInfo(){return null;}public String getClassName(){return cls;}
 public int getChildCount(){return children.size();}public AccessibilityNodeInfo getChild(int i){return children.get(i);}
 public AccessibilityNodeInfo getParent(){return parent;}public int getWindowId(){return 12;}
 public void getBoundsInScreen(Rect r){r.left=left;r.top=top;r.right=left+w;r.bottom=top+h;}
 public boolean refresh(){return true;}public boolean performAction(int type){clicks++;return true;}
 public boolean performAction(int type,Bundle b){text=b.text;return true;}
}''')
make("android.accessibilityservice.AccessibilityService",'''import android.view.accessibility.*;
public class AccessibilityService extends android.content.Context {
 public static final int GLOBAL_ACTION_BACK=1;
 public AccessibilityNodeInfo root;
 public AccessibilityNodeInfo getRootInActiveWindow(){return root;}
 public void onDestroy(){} public boolean performGlobalAction(int i){return true;}
}''')
make("org.json.JSONObject","public class JSONObject {public JSONObject(String s){} public int optInt(String key,int i){return i;}}")
make("kr.openbot.room.Main",'public class Main {public static final String PREF="openbot";static boolean connected;}')
make("kr.openbot.room.UITrial",'''import android.view.accessibility.AccessibilityNodeInfo;
public class UITrial {
 static int tests;
 static void ok(boolean b){if(!b)throw new AssertionError("failure at "+tests);tests++;}
 static AccessibilityNodeInfo v(String id,String label,int y){return new AccessibilityNodeInfo(id,label,y);}
 static AccessibilityNodeInfo screen(){AccessibilityNodeInfo a=v("window","",0);a.h=1800;return a;}
 public static void main(String[] args){
  RoomService s=new RoomService();s.onServiceConnected();
  s.settings.putBoolean("enabled",true).putBoolean("live",false).putString("room","지메").putLong("epoch",1);
  s.init();
  AccessibilityNodeInfo root=screen();s.root=root;
  AccessibilityNodeInfo title=root.add(v("title","지메",40));
  AccessibilityNodeInfo list=root.add(v("list","",130));list.cls="RecyclerView";list.h=1400;
  AccessibilityNodeInfo in=root.add(v("edit","",1650));in.editable=true;
  AccessibilityNodeInfo send=root.add(v("btn_send","전송",1650));send.left=900;send.w=120;send.clickable=true;
  list.add(v("join_notice","이전님이 들어왔습니다.",200));
  s.scan();ok(s.loaded&&s.joins==0);
  list.add(v("join_notice","시험님이 들어왔습니다.",300));
  s.scan();ok(s.joins==1&&in.text.isEmpty()&&s.core.number("j:시험")==0);
  s.settings.putBoolean("live",true).putLong("epoch",2);s.init();s.scan();
  list.add(v("join_notice","dim5l님이 들어왔습니다.",400));s.scan();
  ok(in.text.contains("1번째")&&in.text.contains("규칙"));
  s.scan();ok(send.clicks==1);in.text="";s.nextSend=0;s.scan();ok(s.joins==1);
  AccessibilityNodeInfo row=list.add(v("row","",500));row.add(v("nickname","member",500));row.add(v("message","!규칙",520));
  s.scan();ok(in.text.contains("도배"));in.text="사용자 입력";s.scan();ok(send.clicks==1);in.text="";
  title.text="다른 방";list.add(v("join_notice","other님이 들어왔습니다.",600));s.scan();
  ok(!s.loaded&&s.core.number("j:other")==0);
  title.text="지메";s.scan();ok(s.joins==1);
  s.settings.putBoolean("kick",true);
  AccessibilityNodeInfo link=list.add(v("join_notice","member님이 들어왔습니다.",700));link.clickable=true;
  s.scan();ok(link.clicks==1&&s.stage==1);
  s.root=screen();s.root.add(v("name","member",300));s.root.add(v("type","기본 프로필",400));
  AccessibilityNodeInfo kick=s.root.add(v("button","내보내기",900));kick.clickable=true;
  s.scan();ok(s.stage==2&&kick.clicks==1);
  s.root=screen();AccessibilityNodeInfo question=s.root.add(v("text","other님을 내보내시겠어요?",600));
  AccessibilityNodeInfo okButton=s.root.add(v("accept","확인",900));okButton.clickable=true;
  s.scan();ok(okButton.clicks==0);
  question.text="member님을 내보내시겠어요?";s.scan();ok(okButton.clicks==1);
  s.onDestroy();System.out.println("Mock Android screen checks: "+tests+" passed");
 }
}''')
make("android.os.Parcelable","public interface Parcelable {}")
make("android.os.Build","public class Build {public static class VERSION {public static int SDK_INT=35;}}")
make("android.os.Process",'public class Process {public static String myUserHandle(){return "user";}}')
make("android.content.Intent",'public class Intent {public String text;}')
make("android.app.Person",'public class Person {public String getName(){return "member";}}')
make("android.app.RemoteInput",'''public class RemoteInput {
 public boolean getAllowFreeFormInput(){return true;}
 public String getResultKey(){return "reply";}
 public static void addResultsToIntent(RemoteInput[] a,android.content.Intent i,android.os.Bundle b){i.text=b.text;}
}''')
make("android.app.PendingIntent",'''public class PendingIntent {
 public static class CanceledException extends Exception {private static final long serialVersionUID=1;}
 public static java.util.List<String> replies=new java.util.ArrayList<>();
 public String creator="com.kakao.talk";
 public String getCreatorPackage(){return creator;}
 public boolean isImmutable(){return false;}
 public void send(android.content.Context c,int n,android.content.Intent i)throws CanceledException{replies.add(i.text);}
}''')
make("android.app.Notification",'''public class Notification {
 public android.os.Bundle extras=new android.os.Bundle();public int flags=0;
 public static final String EXTRA_TITLE="title",EXTRA_TEXT="text",EXTRA_SUB_TEXT="sub",EXTRA_CONVERSATION_TITLE="conversation",
  EXTRA_MESSAGES="messages", EXTRA_IS_GROUP_CONVERSATION="group";
 public static int FLAG_GROUP_SUMMARY=1,FLAG_ONGOING_EVENT=2;
 public String id="test";public String getShortcutId(){return id;}
 public static class Action {
  public String title="답장";public boolean locked;
  public static final int SEMANTIC_ACTION_REPLY=1;
  public int getSemanticAction(){return 1;}public boolean isAuthenticationRequired(){return locked;}
  public PendingIntent actionIntent=new PendingIntent();
  public RemoteInput[] getRemoteInputs(){return new RemoteInput[]{new RemoteInput()};}
 }
 public Action[] actions={new Action()};
 public static class WearableExtender {public WearableExtender(Notification n){}public java.util.List<Action> getActions(){return new java.util.ArrayList<>();}}
}''')
make("android.service.notification.StatusBarNotification",'''import android.app.Notification;
public class StatusBarNotification {
 public String pkg="com.kakao.talk";public String getPackageName(){return pkg;}
 public Notification n=new Notification();public Notification getNotification(){return n;}
 public long posted=System.currentTimeMillis();public long getPostTime(){return posted;}public String getUser(){return "user";}
}''')
make("android.service.notification.NotificationListenerService",'''public class NotificationListenerService extends android.content.Context {
 public void onListenerConnected(){}public void onListenerDisconnected(){}public void onDestroy(){}public void onNotificationPosted(StatusBarNotification n){}
}''')
make("kr.openbot.room.ReplyTrial",'''import android.app.*;
import android.os.*;
import android.service.notification.StatusBarNotification;
import android.content.SharedPreferences;
public class ReplyTrial {
 static int checks;
 static void ok(boolean c){if(!c)throw new AssertionError("notification check "+checks);checks++;}
 static Bundle msg(String name,String text,long time){
    Bundle b=new Bundle();b.putCharSequence("sender",name);b.putCharSequence("text",text);b.m.put("time",time);return b;
 }
 public static void main(String[] args){
    ReplyService svc=new ReplyService();svc.onListenerConnected();
    SharedPreferences p=svc.getSharedPreferences(Main.PREF,0);
    p.putBoolean("enabled",true).putBoolean("background",true).putBoolean("live",false)
      .putLong("since",System.currentTimeMillis()).putLong("epoch",3).putString("room","지메");
    StatusBarNotification sbn=new StatusBarNotification();
    Notification n=sbn.n;Bundle b=n.extras;
    b.putCharSequence("sub","지메");b.putCharSequence("title","예시");b.putCharSequence("text","!규칙");
    java.util.List<String> replies=PendingIntent.replies;
    svc.onNotificationPosted(sbn);
    ok(replies.isEmpty()&&p.getString("status","").contains("검사 성공"));
    p.putBoolean("live",true).putLong("epoch",4);
    sbn.pkg="other";svc.onNotificationPosted(sbn);ok(replies.isEmpty());
    sbn.pkg="com.kakao.talk";b.putCharSequence("sub","지메2");svc.onNotificationPosted(sbn);ok(replies.isEmpty());
    b.putCharSequence("sub","지메");n.flags=1;svc.onNotificationPosted(sbn);ok(replies.isEmpty());
    n.flags=0;svc.onNotificationPosted(sbn);ok(replies.size()==1&&replies.get(0).contains("도배"));
    SystemClock.now+=1000;svc.onNotificationPosted(sbn);ok(replies.size()==1);
    b.putCharSequence("conversation","지메");n.id="other";sbn.posted++;
    svc.onNotificationPosted(sbn);ok(replies.size()==1);
    n.id="test";n.actions[0].locked=true;svc.onNotificationPosted(sbn);ok(replies.size()==1);
    n.actions[0].locked=false;sbn.posted++;n.actions[0].actionIntent.creator="wrong";
    svc.onNotificationPosted(sbn);ok(replies.size()==1);
    n.actions[0].actionIntent.creator=sbn.pkg;
    Bundle fresh=msg("다른 회원","!공지",++sbn.posted);
    b.m.put("messages",new Bundle[]{msg("AA","!규칙",1),fresh});
    svc.onNotificationPosted(sbn);ok(replies.size()==2&&replies.get(1).contains("오픈프로필"));
    SystemClock.now+=1000;svc.onNotificationPosted(sbn);ok(replies.size()==2);
    b.m.put("messages",new Bundle[]{fresh,msg("AA","[openbot] !규칙",++sbn.posted),msg(null,"!공지",++sbn.posted)});
    svc.onNotificationPosted(sbn);ok(replies.size()==2);
    b.m.put("messages",new Bundle[]{msg("AA","B님이 들어왔습니다.",++sbn.posted)});
    svc.onNotificationPosted(sbn);ok(replies.size()==2);
    p.putBoolean("enabled",false);b.m.put("messages",new Bundle[]{msg("AA","!공지",++sbn.posted)});
    svc.onNotificationPosted(sbn);ok(replies.size()==2);
    p.putBoolean("enabled",true).putBoolean("background",false);svc.onNotificationPosted(sbn);ok(replies.size()==2);
    p.putBoolean("background",true).putBoolean("hello",true).putLong("epoch",5).putString("words","금지어");
    b.m.put("messages",new Bundle[]{msg("Z","안녕하세요",++sbn.posted)});
    svc.onNotificationPosted(sbn);ok(replies.size()==3&&replies.get(2).contains("반가워요")&&!replies.get(2).contains("번째"));
    SystemClock.now+=1000;
    b.m.put("messages",new Bundle[]{msg("Z","안녕하세요",++sbn.posted)});
    svc.onNotificationPosted(sbn);ok(replies.size()==3);
    for(int i=1;i<=5;i++){
      SystemClock.now+=1000;
      b.m.put("messages",new Bundle[]{msg("Y","금지어",++sbn.posted)});
      svc.onNotificationPosted(sbn);ok(replies.get(replies.size()-1).contains(i+"/5"));
    }
    SystemClock.now+=1000;
    b.m.put("messages",new Bundle[]{msg("Y","!공지",++sbn.posted)});
    svc.onNotificationPosted(sbn);ok(replies.size()==8);
    b.m.put("messages",new Bundle[]{msg("X","!내정보",++sbn.posted)});
    svc.onNotificationPosted(sbn);ok(replies.get(8).contains("입장 미집계"));
    svc.onListenerDisconnected();SystemClock.now+=1000;
    b.m.put("messages",new Bundle[]{msg("X","!규칙",++sbn.posted)});
    svc.onNotificationPosted(sbn);ok(replies.size()==9);
    svc.onDestroy();System.out.println("Mock notification checks: "+checks+" passed");
 }
}''')
src=[str(f) for f in path.glob('*.java')]+['android/src/Core.java','android/src/RoomService.java','android/src/Incoming.java','android/src/ReplyService.java']
subprocess.run(['java','-jar',str(pathlib.Path(os.environ['SDK'])/'ecj.jar'),'-source','1.8','-target','1.8','-encoding','UTF-8','-proc:none','-d',str(root/'out')]+src,check=True)
subprocess.run(['java','-cp',str(root/'out'),'kr.openbot.room.UITrial'],check=True)

subprocess.run(['java','-cp',str(root/'out'),'kr.openbot.room.ReplyTrial'],check=True)
