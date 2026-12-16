package app.pagewave.tv;

import java.util.*;

// Offsets stay relative to the section. A spread never borrows text from
// the following section, so navigation and sync keep the same boundaries.
final class ReadingPages extends ArrayList<Integer> {
    int locate(int offset){
        int result=Collections.binarySearch(this,offset);
        return result>=0?result:Math.max(0,-result-2);
    }
    static int first(int page,boolean spread){return spread?page-page%2:page;}
    static int step(int page,int direction,boolean spread){
        return first(page,spread)+direction*(spread?2:1);
    }
}
