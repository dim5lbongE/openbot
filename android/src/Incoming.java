package kr.openbot.room;

import java.util.*;

// Strict room matching. Never derive an entry event from somebody's chat text.
final class Incoming {
    final String author, text;
    final long time;
    static final long MAX_AGE=60000;
    Incoming(String author,String text,long time){this.author=author;this.text=text;this.time=time;}
    static String clean(CharSequence s){return s==null?"":s.toString().trim();}
    static boolean matches(String wanted,String conversation,String sub,String title){
        if(wanted.isEmpty())return false;
        if(!conversation.isEmpty())return wanted.equals(conversation);
        if(!sub.isEmpty())return wanted.equals(sub);
        return wanted.equals(title);
    }
    static Incoming safe(String author,String text,long time){
        author=author.trim();text=text.trim();
        if(author.isEmpty()||author.length()>60||author.contains("\n")||author.contains("\r")||
            text.isEmpty()||text.length()>4096||text.startsWith(Core.PREFIX.trim())||
            text.equals("새로운 메시지가 있습니다.")||text.equals("새 메시지가 있습니다."))return null;
        return new Incoming(author,text,time);
    }
    static Incoming plain(String room,String conversation,String sub,String title,String body,long time){
        if(!matches(room,conversation,sub,title))return null;
        if(!title.isEmpty()&&!title.equals(room)&&(!conversation.isEmpty()||!sub.isEmpty()))
            return safe(title,body,time);
        // Title-only notices are ambiguous with direct messages from a namesake.
        if(conversation.isEmpty()&&sub.isEmpty())return null;
        int sep=body.indexOf(": ");
        if(sep<=0)return null;
        return safe(body.substring(0,sep),body.substring(sep+2),time);
    }
    static final class Filter {
        private final LinkedHashSet<String> seen=new LinkedHashSet<>();
        long last=0;
        boolean take(Incoming m,long now,long since){
            if(m==null||m.time<since||m.time<now-MAX_AGE||m.time>now+5000||m.time<last)return false;
            String key=m.time+":"+m.author.length()+":"+m.author+":"+m.text.hashCode();
            if(!seen.add(key))return false;
            if(seen.size()>256)seen.remove(seen.iterator().next());
            last=m.time;
            return true;
        }
    }
}
