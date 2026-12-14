package kr.openbot.room;

import java.util.*;
import java.util.regex.*;

final class Core {
    static final String PREFIX = "[openbot] ";
    static final String NOTICE = "오픈프로필로 참여해 주세요.";
    static final String RULES = "도배·금지어 경고 5회부터 봇 이용이 제한됩니다.";
    static final Pattern SYSTEM = Pattern.compile("^(.{1,40}?)님이 (들어왔습니다|입장했습니다|입장하셨습니다|나갔습니다|퇴장했습니다)[.!]?$");
    static class Row {
        final String name, body, kind, signature;
        Row(String kind,String name,String body,String stamp){
            this.kind=kind; this.name=name; this.body=body;
            this.signature=kind+"\0"+name+"\0"+body+"\0"+stamp;
        }
    }
    static Row system(String line) {
        Matcher m=SYSTEM.matcher(line.trim());
        if(!m.matches())return null;
        String name=m.group(1).trim();
        if(name.isEmpty() || name.contains("님이 ") || name.contains(" 외 ") || name.contains(","))return null;
        return new Row(m.group(2).matches("나갔습니다|퇴장했습니다")?"leave":"join",name,"","");
    }
    // A viewport with no common history is a new baseline, never a burst of joins.
    static int firstNew(List<String> previous,List<String> current){
        for(int n=Math.min(previous.size(),current.size());n>0;n--)
            if(previous.subList(previous.size()-n,previous.size()).equals(current.subList(0,n)))return n;
        return current.size();
    }
    static boolean basic(Collection<String> labels,String name){
        if(Collections.frequency(labels,name)!=1 || name.length()<1 || name.matches(".*(프로필|내보내기|확인).*"))return false;
        for(String l:labels)if(l.contains("오픈프로필")||l.contains("오픈 프로필"))return false;
        return labels.contains("카카오프렌즈 프로필")||labels.contains("기본 프로필")||
          labels.contains("기본프로필")||labels.contains("카카오톡 기본 프로필")||labels.contains("톡 프로필");
    }
    static boolean confirms(String s,String name){
        if(name.isEmpty())return false;
        return s.equals(name+"님을 내보내시겠습니까?") ||
            s.equals(name+"님을 내보내시겠어요?") ||
            s.equals(name+"님을 채팅방에서 내보내시겠습니까?") ||
            s.equals(name+"님을 채팅방에서 내보내시겠어요?") ||
            s.equals(name+"님을 내보내고 다시 참여하지 못하게 합니다.");
    }
    interface Storage { String read(String k,String def); void put(String k,String value); }
    final Storage store;
    final Map<String,ArrayDeque<Long>> recent=new HashMap<>();
    Core(Storage s){store=s;}
    int number(String k){return Integer.parseInt(store.read(k,"0"));}
    int add(String k){int n=number(k)+1;store.put(k,Integer.toString(n));return n;}
    boolean blocked(String n){return number("b:"+n)>0;}
    String violation(String name,String text,long now,String words){
        ArrayDeque<Long> queue=recent.get(name);
        if(queue==null){queue=new ArrayDeque<>();recent.put(name,queue);}
        while(!queue.isEmpty()&&now-queue.peekFirst()>=5000)queue.removeFirst();
        queue.addLast(now);
        boolean spam=queue.size()>=5;
        if(spam)queue.clear();
        for(String w:words.toLowerCase(Locale.ROOT).split(","))
            if(!w.trim().isEmpty()&&text.toLowerCase(Locale.ROOT).contains(w.trim()))return "금지어";
        return spam?"도배":"";
    }
    static String rankName(String c){
        if(!c.startsWith("!"))return "";
        String s=c.substring(1).trim();
        String name=s.startsWith("순위 ")?s.substring(3).trim():s.endsWith("순위")?s.substring(0,s.length()-2).trim():"";
        return !name.matches("[.]+")&&name.length()<=100&&name.matches("[\\p{L}\\p{N} ._!?&()'+-]+")?name:"";
    }
    static class Record {
        final String name,level;
        int rank=0;
        Record(String name,String level){this.name=name;this.level=level;}
    }
    static String board(List<Record> records){
        records.sort((a,b)->{
            int c=Integer.compare(a.rank>0?a.rank:Integer.MAX_VALUE,b.rank>0?b.rank:Integer.MAX_VALUE);
            return c!=0?c:a.name.compareTo(b.name);
        });
        StringBuilder s=new StringBuilder("하디 리더보드");
        if(records.isEmpty())s.append(" · 등록 없음");
        int n=0;
        for(Record r:records){
            s.append("\n").append(++n).append(". ").append(r.name).append(" · ").append(r.level)
             .append(r.rank>0?" (#"+r.rank+")":" (미확인)");
            if(n>=10)break;
        }
        return s.toString();
    }
    String accept(Row row,long now,String time,String notice,String rules,String words){
        String n=row.name,c=row.body.trim(), id="j:"+n;
        if(row.kind.equals("join")){
            int count=add(id);
            return n+" 님, "+time+" · "+count+"번째 입장입니다.\n"+
                (blocked(n)?"차단 기록이 있는 닉네임입니다. 방장 확인 필요":"환영합니다!\n📢 공지 · "+notice+"\n📋 규칙 · "+rules);
        }
        if(row.kind.equals("self")){
            if(c.equals("!공지"))return notice;
            if(c.equals("!규칙"))return rules;
            if(c.equals("!도움말"))return "!공지 · !규칙 · !내정보 · !순위 GRIEF · !리더보드";
            return "";
        }
        if(!row.kind.equals("chat")||blocked(n)||c.startsWith(PREFIX))return "";
        String reason=violation(n,c,now,words);
        if(!reason.isEmpty()){
            int count=add("w:"+n);
            if(count>=5)store.put("b:"+n,"1");
            return n+" 님 · "+reason+" 경고 "+count+"/5"+(count>=5?" · 봇 이용 자동 차단":"");
        }
        if(c.equals("!공지"))return notice;
        if(c.equals("!규칙"))return rules;
        if(c.equals("!내정보"))return n+" · 관측 입장 "+number(id)+"회 · 경고 "+number("w:"+n)+"회";
        if(c.equals("!도움말"))return "!공지 · !규칙 · !내정보 · !순위 GRIEF · !리더보드";
        if(c.equals("!순위"))return "예) !순위 GRIEF";
        return "";
    }
}
