package kr.openbot.room;
import java.util.*;
class CoreTest {
    static int passed=0;
    static void check(boolean test){
        if(!test) throw new AssertionError("Failed "+(passed+1));
        passed++;
    }
    public static void main(String[] args){
        final Map<String,String> db=new HashMap<>();
        Core.Storage data=new Core.Storage(){
            public String read(String k,String d){return db.getOrDefault(k,d);}
            public void put(String k,String v){db.put(k,v);}
        };
        Core b=new Core(data);
        check(Core.system("A님이 들어왔습니다.").name.equals("A"));
        check(Core.system("A님이 나갔습니다.").kind.equals("leave"));
        check(Core.system("A님이 들어왔습니다. 다른 문구")==null);
        check(Core.system("A 외 3명님이 들어왔습니다.")==null);
        check(b.accept(Core.system("A님이 들어왔습니다."),0,"09:00","X","Y","").contains("1번째"));
        check(b.accept(Core.system("B님이 들어왔습니다."),0,"09:00","X","Y","").contains("1번째"));
        check(new Core(data).accept(Core.system("A님이 들어왔습니다."),0,"09:00","X","Y","").contains("2번째"));
        check(Core.firstNew(Arrays.asList("1","2","3"),Arrays.asList("2","3","4"))==2);
        check(Core.firstNew(Arrays.asList("1","2","3"),Arrays.asList("1","2","3"))==3);
        check(Core.firstNew(Arrays.asList("1","2"),Arrays.asList("x","y"))==2);
        check(Core.basic(Arrays.asList("A","기본 프로필"),"A"));
        check(!Core.basic(Arrays.asList("B","기본 프로필"),"A"));
        check(!Core.basic(Arrays.asList("A","기본 프로필","오픈프로필"),"A"));
        check(!Core.basic(Arrays.asList("A","내보내기"),"A"));
        check(Core.confirms("A님을 내보내시겠어요?","A"));
        check(!Core.confirms("AA님을 내보내시겠어요?","A"));
        check(!Core.confirms("내보내시겠어요?","A"));
        check(Core.rankName("!순위 Tidal Wave").equals("Tidal Wave"));
        check(Core.rankName("!GRIEF순위").equals("GRIEF"));
        check(Core.rankName("!순위 https://foo.com").equals(""));
        for(int i=1;i<=5;i++){
            String s=b.accept(new Core.Row("chat","A","BAD",""),i,"","","","bad");
            check(s.contains(i+"/5"));
        }
        check(new Core(data).blocked("A"));
        check(!new Core(data).blocked("B"));
        check(b.accept(new Core.Row("chat","A","!공지",""),6,"","안내","","").isEmpty());
        for(int i=1;i<=5;i++)check(b.violation("B","ok",i,"").equals(i==5?"도배":""));
        check(!Core.basic(Arrays.asList("A","A","기본 프로필"),"A"));
        check(!Core.basic(Arrays.asList("기본 프로필","내보내기"),"기본 프로필"));
        check(b.accept(new Core.Row("self","","!공지",""),1,"","공지문","","").equals("공지문"));
        Core.Record q=new Core.Record("X","GRIEF"),z=new Core.Record("Y","Other");
        q.rank=1;
        check(Core.board(Arrays.asList(z,q)).startsWith("하디 리더보드\n1. X"));
        System.out.println("Android core assertions: "+passed+" passed");
    }
}
