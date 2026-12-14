package kr.openbot.room;

import android.app.*;
import android.content.*;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.os.*;
import android.provider.Settings;
import android.view.*;
import android.widget.*;

public class Main extends Activity {
    SharedPreferences p;
    LinearLayout box;
    TextView status;
    EditText title,notice,rules,words,member;
    CheckBox kick,background,hello;
    final Handler timer=new Handler(Looper.getMainLooper());
    final Runnable tick=new Runnable(){public void run(){update();timer.postDelayed(this,1500);}};
    static volatile boolean connected;
    static final String PREF="openbot";
    int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
    GradientDrawable style(int color,int border){
        GradientDrawable g=new GradientDrawable();
        g.setColor(color);g.setCornerRadius(dp(14));g.setStroke(dp(1),border);
        return g;
    }
    void add(View v,int gap){
        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,-2);
        lp.setMargins(0,dp(gap),0,0); box.addView(v,lp);
    }
    TextView label(String s,int size,int gap){
        TextView t=new TextView(this); t.setText(s);t.setTextSize(size);
        t.setTextColor(size>=17?0xff162349:0xff40506b);t.setLineSpacing(dp(3),1);
        if(size>=17)t.setTypeface(Typeface.DEFAULT_BOLD);
        add(t,gap);return t;
    }
    EditText edit(String key,String def,String hint,int max) {
        EditText e=new EditText(this);
        e.setHint(hint);e.setText(p.getString(key,def));e.setTextSize(16);
        e.setTextColor(0xff182c48); e.setHintTextColor(0xff697995);
        e.setBackground(style(Color.WHITE,0xffd7deeb));e.setPadding(dp(14),dp(12),dp(14),dp(12));
        e.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(max)});
        add(e,6);return e;
    }
    void button(String s,int bg,View.OnClickListener click) {
        Button b=new Button(this);b.setText(s);b.setAllCaps(false);b.setTextSize(16);
        b.setTextColor(Color.WHITE);b.setBackground(style(bg,bg));b.setOnClickListener(click);add(b,10);
    }
    String value(EditText e){return e.getText().toString().trim();}
    void say(String s){Toast.makeText(this,s,Toast.LENGTH_LONG).show();}
    void save(boolean live){
        String room=value(title);
        if(room.isEmpty()||room.contains("\n")){say("대상 방 제목을 정확히 입력하세요.");return;}
        boolean bg=background.isChecked();
        if(bg&&!ReplyService.connected){say("알림 접근 설정에서 openbot을 허용하세요.");return;}
        if(!bg&&!connected){say("접근성 설정에서 openbot을 먼저 켜세요.");return;}
        boolean remove=!bg&&live&&kick.isChecked();
        Runnable start=()->{
            p.edit().putString("room",room).putString("notice",value(notice))
                .putString("rules",value(rules)).putString("words",value(words))
                .putBoolean("background",bg).putBoolean("hello",hello.isChecked()).putLong("since",System.currentTimeMillis())
                .putBoolean("kick",remove).putBoolean("live",live).putBoolean("enabled",true)
                .putLong("epoch",System.nanoTime()).putString("stats","").putString("status",bg?"카톡방을 닫고 다른 참여자의 새 알림을 기다리세요.":"대상 채팅방을 열고 최신 메시지로 이동하세요.").apply();
            update();say(bg?"백그라운드 알림 대기 중":"카카오톡에서 지정한 방 하나만 열어 두세요.");
        };
        if(!live){start.run();return;}
        new AlertDialog.Builder(this).setTitle("본계정 자동 발송 시작")
          .setMessage("대상 방  ·  "+room+"\n\n같은 제목의 다른 방이 없는지 확인하세요. 표시되는 닉네임으로 집계하므로 동명이인과 닉네임 변경은 구분되지 않습니다. 계정 이용 제한과 오발송 위험이 있습니다."+
          (bg?"\n\n이 방의 새 카톡 알림에 바로 답장합니다. 입장 집계와 내보내기는 중지됩니다.":remove?"\n\n자동 내보내기가 켜집니다. 프로필 종류와 대상 이름을 모두 확인한 경우에만 작동합니다. 방장 권한이 필요하고 잘못 내보낼 위험이 있습니다.":"\n\n실제 내보내기는 꺼져 있습니다."))
          .setNegativeButton("취소",null).setPositiveButton("시작",(d,w)->start.run()).show();
    }
    void update(){
        boolean bg=p.getBoolean("background",true);
        boolean on=p.getBoolean("enabled",false)&&(bg?ReplyService.connected:connected);
        status.setText((bg?(ReplyService.connected?"알림 연결됨":"알림 연결 대기"):(connected?"화면 연결됨":"화면 연결 대기"))+"  ·  "+(on?(p.getBoolean("live",false)?"자동 응답 중":"읽기 전용 검사"):"중지됨")+
          (on?"\n사용 중인 방  "+p.getString("room",""):"")+"\n"+p.getString("status","아래에서 방과 규칙을 설정하세요.")+
          "\n"+p.getString("stats",""));
    }
    @Override protected void onResume(){super.onResume();timer.removeCallbacks(tick);tick.run();}
    @Override protected void onPause(){timer.removeCallbacks(tick);super.onPause();}
    @SuppressWarnings("deprecation")
    @Override public void onCreate(Bundle b){
        super.onCreate(b);
        p=getSharedPreferences(PREF,0);
        ScrollView sc=new ScrollView(this);
        sc.setBackgroundColor(0xfff2f5fc);
        box=new LinearLayout(this);box.setOrientation(LinearLayout.VERTICAL);box.setPadding(dp(21),dp(28),dp(21),dp(52));
        sc.addView(box);setContentView(sc);
        sc.setOnApplyWindowInsetsListener((v,i)->{v.setPadding(0,i.getSystemWindowInsetTop(),0,i.getSystemWindowInsetBottom());return i;});
        label("OPENBOT     /     ANDROID    3.6",13,0).setTextColor(0xff2948bf);
        label("우리 방 자동 응답",28,4);
        status=label("",15,14);status.setPadding(dp(16),dp(14),dp(16),dp(14));status.setBackground(style(0xffe2eaff,0xffd7e3ff));
        button("즉시 중지",0xffab344e,v->{p.edit().putBoolean("enabled",false).putBoolean("kick",false).putString("status","사용자가 중지했습니다.").apply();kick.setChecked(false);update();});
        label("1   대상 방",18,20);
        title=edit("room","","카톡 상단에 표시되는 방 제목",80);
        label("카톡 알림에 표시되는 방 제목과 정확히 맞추세요. 같은 이름의 방이 여럿이면 시작하지 마세요.",14,6);
        background=new CheckBox(this);background.setText("백그라운드 알림 모드 · 권장");background.setTextSize(17);background.setChecked(true);add(background,14);
        TextView mode=label("",14,6);
        hello=new CheckBox(this);hello.setText("첫 일반 발화에 공지·규칙 인사 (닉네임당 한 번)");hello.setChecked(p.getBoolean("hello",true));add(hello,6);
        label("2   입장 안내와 자동 경고",18,20);
        label("공지",14,8);notice=edit("notice",Core.NOTICE,"입장 공지",240);
        label("규칙",14,9);rules=edit("rules",Core.RULES,"채팅 규칙",240);
        label("금지어 · 쉼표로 구분, 비우면 도배만 감지",14,9);words=edit("words","","예시단어1,예시단어2",240);
        kick=new CheckBox(this);kick.setText("기본·카카오프렌즈 프로필 자동 내보내기");kick.setTextSize(15);
        kick.setChecked(p.getBoolean("kick",false));add(kick,12);
        label("3   권한과 실행",18,20);
        TextView desc=label("",14,8);
        button("선택한 모드 권한 설정 열기",0xff40516c,v->{
            String action=background.isChecked()?Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS:Settings.ACTION_ACCESSIBILITY_SETTINGS;
            try{startActivity(new Intent(action));}catch(ActivityNotFoundException ex){say("기기 설정에서 알림 접근 또는 접근성을 검색하세요.");}
        });
        Runnable showMode=()->{
            boolean bg=background.isChecked();
            hello.setVisibility(bg?View.VISIBLE:View.GONE);
            kick.setVisibility(bg?View.GONE:View.VISIBLE);
            mode.setText(bg?"카톡방을 닫아도 새 알림의 답장 버튼으로 동작합니다. 입장 횟수와 강퇴는 지원되지 않습니다.":"화면 모드 · 카톡방을 열어 두어야 합니다. 자동 내보내기는 실험 기능입니다.");
            desc.setText((bg?"알림 접근 권한은 다른 앱 알림도 볼 수 있는 권한입니다. openbot은 카카오톡만 선별해 지정 방 알림을 처리하며 본인 계정으로 답장을 보냅니다. 접근성은 필요 없습니다.":"접근성으로 카카오톡 화면을 읽고 본인 계정으로 답장하며 선택 시 내보내기를 누릅니다.")+
                " 닉네임별 기록은 기기에 저장합니다. 순위 조회에는 맵 이름만 Render로 전송합니다. 참가자에게 알리고 시험방에서 시작하세요.");
        };
        background.setOnCheckedChangeListener((v,bg)->showMode.run());showMode.run();
        button("읽기 전용 검사 시작",0xff4063a7,v->save(false));
        button("설정 저장 및 자동 응답 시작",0xff2848c9,v->save(true));
        label("검사 중에는 새 입장과 메시지를 감지해도 전송하거나 누적하지 않습니다. 알림 모드에서는 카톡방을 닫고 다른 참여자에게 !규칙 전송을 부탁하세요. 상단 검사 결과를 확인한 후 자동 응답을 시작하세요.",14,8);
        button("연결된 알림방 ID 초기화",0xff40516c,v->{
            if(p.getBoolean("enabled",false)){say("먼저 즉시 중지를 누르세요.");return;}
            if(!value(title).isEmpty()){RoomService.memberData(this,value(title)).edit().remove("shortcut").apply();say("대화 ID 초기화 완료");}
        });
        label("회원 기록 확인",18,20);
        member=edit("unused","","정확한 닉네임",40);
        button("입장 횟수와 경고 확인",0xff40516c,v->{
            if(value(member).isEmpty())return;
            SharedPreferences db=RoomService.memberData(this,value(title));String n=value(member);
            say(n+" · 입장 "+db.getString("j:"+n,"0")+"회 · 경고 "+db.getString("w:"+n,"0")+"회 · "+("1".equals(db.getString("b:"+n,"0"))?"차단":"정상"));
        });
        EditText level=edit("level_input","","한국포럼 맵 이름",100);
        button("하디 등록 또는 수정",0xff40516c,v->{
            String n=value(member),map=value(level);
            if(n.isEmpty()||n.contains("\n")||value(title).isEmpty()||map.isEmpty()||!Core.rankName("!순위 "+map).equals(map)){say("방 제목, 닉네임과 맵 이름을 확인하세요.");return;}
            RoomService.memberData(this,value(title)).edit().putString("level:"+n,map).apply();
            say("하디 등록 완료 · 방에서 !리더보드로 확인하세요.");
        });
        button("하디 삭제",0xff40516c,v->{
            String n=value(member);if(n.isEmpty())return;
            RoomService.memberData(this,value(title)).edit().remove("level:"+n).apply();say("하디 삭제 완료");
        });
        button("선택 회원 경고 초기화 및 차단 해제",0xff40516c,v->{
            String n=value(member);if(n.isEmpty())return;
            new AlertDialog.Builder(this).setTitle(n+" 님 기록 변경").setMessage("입장 횟수는 유지됩니다.")
            .setPositiveButton("해제",(d,w)->{RoomService.memberData(this,value(title)).edit().remove("b:"+n).remove("w:"+n).apply();say("해제했습니다.");})
            .setNegativeButton("취소",null).show();
        });
    }
}
