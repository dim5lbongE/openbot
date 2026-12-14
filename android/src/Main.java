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
    CheckBox kick;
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
        if(!connected){say("접근성 설정에서 openbot을 먼저 켜세요.");return;}
        boolean remove=live&&kick.isChecked();
        Runnable start=()->{
            p.edit().putString("room",room).putString("notice",value(notice))
                .putString("rules",value(rules)).putString("words",value(words))
                .putBoolean("kick",remove).putBoolean("live",live).putBoolean("enabled",true)
                .putLong("epoch",System.nanoTime()).putString("status","대상 채팅방을 열고 최신 메시지로 이동하세요.").apply();
            update();say("카카오톡에서 지정한 방 하나만 열어 두세요.");
        };
        if(!live){start.run();return;}
        new AlertDialog.Builder(this).setTitle("본계정 자동 발송 시작")
          .setMessage("대상 방  ·  "+room+"\n\n같은 제목의 다른 방이 없는지 확인하세요. 화면에 표시되는 닉네임으로 집계하므로 동명이인과 닉네임 변경은 구분되지 않습니다. 계정 이용 제한과 오발송 위험이 있습니다."+
          (remove?"\n\n자동 내보내기가 켜집니다. 프로필 종류와 대상 이름을 모두 확인한 경우에만 작동합니다. 방장 권한이 필요하고 잘못 내보낼 위험이 있습니다.":"\n\n실제 내보내기는 꺼져 있습니다."))
          .setNegativeButton("취소",null).setPositiveButton("시작",(d,w)->start.run()).show();
    }
    void update(){
        boolean on=p.getBoolean("enabled",false)&&connected;
        status.setText((connected?"접근성 연결됨":"접근성 꺼짐")+"  ·  "+(on?(p.getBoolean("live",false)?"자동 응답 중":"읽기 전용 검사"):"중지됨")+
          (on?"\n사용 중인 방  "+p.getString("room",""):"")+"\n"+p.getString("status","아래에서 방과 규칙을 설정하세요.")+
          "\n"+p.getString("stats",""));
    }
    @Override protected void onResume(){super.onResume();update();}
    @SuppressWarnings("deprecation")
    @Override public void onCreate(Bundle b){
        super.onCreate(b);
        p=getSharedPreferences(PREF,0);
        ScrollView sc=new ScrollView(this);
        sc.setBackgroundColor(0xfff2f5fc);
        box=new LinearLayout(this);box.setOrientation(LinearLayout.VERTICAL);box.setPadding(dp(21),dp(28),dp(21),dp(52));
        sc.addView(box);setContentView(sc);
        sc.setOnApplyWindowInsetsListener((v,i)->{v.setPadding(0,i.getSystemWindowInsetTop(),0,i.getSystemWindowInsetBottom());return i;});
        label("OPENBOT     /     ANDROID    3.5",13,0).setTextColor(0xff2948bf);
        label("우리 방 자동 응답",28,4);
        status=label("",15,14);status.setPadding(dp(16),dp(14),dp(16),dp(14));status.setBackground(style(0xffe2eaff,0xffd7e3ff));
        button("즉시 중지",0xffab344e,v->{p.edit().putBoolean("enabled",false).putBoolean("kick",false).putString("status","사용자가 중지했습니다.").apply();kick.setChecked(false);update();});
        label("1   대상 방",18,20);
        title=edit("room","","카톡 상단에 표시되는 방 제목",80);
        label("방이 화면에 열린 동안에만 작동합니다. 동일한 제목의 방이 여러 개라면 시작하지 마세요.",14,6);
        label("2   입장 안내와 자동 경고",18,20);
        label("공지",14,8);notice=edit("notice",Core.NOTICE,"입장 공지",240);
        label("규칙",14,9);rules=edit("rules",Core.RULES,"채팅 규칙",240);
        label("금지어 · 쉼표로 구분, 비우면 도배만 감지",14,9);words=edit("words","","예시단어1,예시단어2",240);
        kick=new CheckBox(this);kick.setText("기본·카카오프렌즈 프로필 자동 내보내기");kick.setTextSize(15);
        kick.setChecked(p.getBoolean("kick",false));add(kick,12);
        label("실험 기능입니다. 프로필 종류가 표시되지 않거나 대상이 모호하면 처리하지 않습니다. 경고 5회는 봇 응답만 차단합니다.",14,4);
        label("3   권한과 실행",18,20);
        label("접근성 서비스는 카카오톡 화면에서 대화와 입장 문구를 읽고 본인 계정으로 메시지를 보내며, 선택 시 내보내기를 누릅니다. 닉네임·횟수는 기기에 저장합니다. 순위 조회 시 맵 이름만 openbot 서버에 전송합니다. 참가자에게 알리고 먼저 별도 시험방을 이용하세요.",14,8);
        button("접근성 설정 열기",0xff40516c,v->startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)));
        button("읽기 전용 검사 시작",0xff4063a7,v->save(false));
        button("설정 저장 및 자동 응답 시작",0xff2848c9,v->save(true));
        label("검사 중에는 새 입장과 메시지를 감지해도 전송하거나 누적하지 않습니다. 카톡을 열었다가 이 앱으로 돌아와 상단 상태를 확인하세요.",14,8);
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
