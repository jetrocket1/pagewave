package app.pagewave.tv;

import java.util.*;
import app.pagewave.tv.Connect.Book;

// TV has one horizontal row. Keep the selected book in view after refreshing,
// including when its listening position changes the sort order.
final class TVShelf {
    static final int COLUMNS=5;
    // Decode shelf thumbnails near display size. Retain the existing 800px
    // ceiling for the large player and any unusually large source images.
    static int sample(int width,int height,int target){
        int longest=Math.max(width,height),size=1;
        while(longest/size>800||longest/(size*2)>=Math.max(1,target))size*=2;
        return size;
    }
    static String clock(long ms){
        long t=Math.max(0,ms)/1000;
        int minutes=(int)(t/60%60),seconds=(int)(t%60);
        return (t>=3600?t/3600+":":"")+(minutes<10?"0":"")+minutes+":"+(seconds<10?"0":"")+seconds;
    }
    final List<Book> list=new ArrayList<>();
    final int page,last,count,focus;
    TVShelf(List<Book> books,boolean filtered,int page,int focus,String returnBook){
        for(Book b:books)if(!filtered||(!b.done&&!b.source.optBoolean("dnf")&&b.pos>0))list.add(b);
        for(int i=0;i<list.size();i++)if(list.get(i).id.equals(returnBook)){
            page=i/COLUMNS;focus=i%COLUMNS;break;
        }
        last=Math.max(0,(list.size()-1)/COLUMNS);
        this.page=Math.max(0,Math.min(page,last));
        count=Math.min(COLUMNS,list.size()-this.page*COLUMNS);
        this.focus=Math.min(focus,count-1);
    }
    Book at(int col){return list.get(page*COLUMNS+col);}
    static String timeLeft(Book b){
        if(b.source.optBoolean("dnf"))return "DNF";
        if(b.done)return "Finished";
        long minutes=(Math.max(0,b.duration-b.pos)+59999)/60000;
        return (minutes>=60?minutes/60+" h ":"")+(minutes%60)+" min"+(b.pos>0?" left":"");
    }
    static List<Book> picks(List<Book> books,Book lead){
        List<Book> picks=new ArrayList<>();
        Book next=Connect.nextVolume(books,lead);
        if(next!=null)picks.add(next);
        for(Book b:books)if(b!=lead&&b!=next&&!b.source.optBoolean("dnf")&&picks.size()<4)picks.add(b);
        return picks;
    }
}
