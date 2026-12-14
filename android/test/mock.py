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
make("android.os.Bundle","public class Bundle {public String text;public void putCharSequence(String k,String v){text=v;}}")
make("android.os.Looper","public class Looper {public static Looper getMainLooper(){return new Looper();}}")
make("android.os.Handler","public class Handler {public Handler(Looper l){}public void removeCallbacksAndMessages(Object o){}public void removeCallbacks(Runnable r){}public void postDelayed(Runnable r,int d){}public void post(Runnable r){r.run();}}")
make("android.os.SystemClock","public class SystemClock {public static long elapsedRealtime(){return System.currentTimeMillis();}}")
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
src=[str(f) for f in path.glob('*.java')]+['android/src/Core.java','android/src/RoomService.java']
subprocess.run(['java','-jar',str(pathlib.Path(os.environ['SDK'])/'ecj.jar'),'-source','1.8','-target','1.8','-encoding','UTF-8','-proc:none','-d',str(root/'out')]+src,check=True)
subprocess.run(['java','-cp',str(root/'out'),'kr.openbot.room.UITrial'],check=True)
