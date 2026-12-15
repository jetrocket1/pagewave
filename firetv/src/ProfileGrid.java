package app.pagewave.tv;

// Coordinates use the same logical canvas as the shelf (390×710 or 960×540).
final class ProfileGrid {
    final int width,columns,rows,start,end,headingY,diameter,cardWidth,cardHeight;
    private final int originY,gap;
    ProfileGrid(boolean phone,int total,int focus){
        width=phone?390:960;
        columns=phone?2:4;
        start=focus/capacity()*capacity();
        end=Math.min(start+capacity(),total);
        rows=(end-start+columns-1)/columns;
        gap=phone?9:14;
        cardWidth=phone?169:204;
        diameter=phone?(rows==3?80:100):(rows==2?80:122);
        cardHeight=diameter+68;
        int available=phone?563:385;
        headingY=(phone?59:68)+(available-76-rows*cardHeight-(rows-1)*gap)/2;
        originY=headingY+76;
    }
    int capacity(){return columns==2?6:8;}
    int x(int index){
        int col=(index-start)%columns;
        int count=Math.min(columns,end-index+col);
        return (width-count*cardWidth-(count-1)*gap)/2+col*(cardWidth+gap);
    }
    int y(int index){return originY+(index-start)/columns*(cardHeight+gap);}
}
