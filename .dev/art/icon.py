# (the icon: drawn by this script, ours, clean-room: python3 .dev/art/icon.py writes icon.png; copied to media/icon.png)
import cairocffi as cairo, math, random
S=512
surf=cairo.ImageSurface(cairo.FORMAT_ARGB32,S,S); c=cairo.Context(surf)
def rrect(x,y,w,h,r):
    c.new_sub_path(); c.arc(x+w-r,y+r,r,-math.pi/2,0); c.arc(x+w-r,y+h-r,r,0,math.pi/2)
    c.arc(x+r,y+h-r,r,math.pi/2,math.pi); c.arc(x+r,y+r,r,math.pi,3*math.pi/2); c.close_path()
# deep green tile
rrect(8,8,496,496,96); g=cairo.LinearGradient(0,0,0,S); g.add_color_stop_rgb(0,0.20,0.40,0.26); g.add_color_stop_rgb(1,0.10,0.24,0.15)
c.set_source(g); c.fill_preserve(); c.set_source_rgb(0.85,0.70,0.36); c.set_line_width(10); c.stroke()
# open journal: two parchment pages
def page(x0,tilt):
    c.save(); c.translate(256,300); c.rotate(tilt)
    c.move_to(0,-150); c.curve_to(x0*0.4,-170,x0*0.8,-165,x0,-150); c.line_to(x0,120); c.curve_to(x0*0.8,105,x0*0.4,110,0,130); c.close_path()
    pg=cairo.LinearGradient(0,-160,0,130); pg.add_color_stop_rgb(0,0.98,0.92,0.76); pg.add_color_stop_rgb(1,0.90,0.80,0.58)
    c.set_source(pg); c.fill_preserve(); c.set_source_rgb(0.42,0.20,0.09); c.set_line_width(7); c.set_line_join(cairo.LINE_JOIN_ROUND); c.stroke()
    c.restore()
page(-185,0); page(185,0)
# map path on right page: dashed trail ending at a pin
c.set_source_rgb(0.42,0.20,0.09); c.set_line_width(7); c.set_dash([16,12]); c.set_line_cap(cairo.LINE_CAP_ROUND)
c.move_to(285,370); c.curve_to(330,330,300,280,350,250); c.curve_to(385,228,400,210,395,185); c.stroke(); c.set_dash([])
# pin
px,py=395,170
c.move_to(px,py+62); c.curve_to(px-10,py+30,px-40,py+18,px-40,py-12); c.arc(px,py-12,40,math.pi,0); c.curve_to(px+40,py+18,px+10,py+30,px,py+62); c.close_path()
c.set_source_rgb(0.80,0.18,0.14); c.fill_preserve(); c.set_source_rgb(0.42,0.20,0.09); c.set_line_width(6); c.stroke()
c.arc(px,py-12,15,0,2*math.pi); c.set_source_rgb(0.98,0.92,0.76); c.fill()
# compass rose on left page
cx,cy,R=165,290,62
c.set_source_rgb(0.42,0.20,0.09); c.set_line_width(5); c.arc(cx,cy,R,0,2*math.pi); c.stroke()
for k in range(4):
    a=k*math.pi/2
    c.move_to(cx+math.sin(a)*(R-6),cy-math.cos(a)*(R-6)); c.line_to(cx+math.sin(a+math.pi/2)*12,cy-math.cos(a+math.pi/2)*12)
    c.line_to(cx,cy); c.close_path(); c.set_source_rgb(0.80,0.18,0.14) if k==0 else c.set_source_rgb(0.42,0.20,0.09); c.fill()
    c.move_to(cx+math.sin(a)*(R-6),cy-math.cos(a)*(R-6)); c.line_to(cx+math.sin(a-math.pi/2)*12,cy-math.cos(a-math.pi/2)*12)
    c.line_to(cx,cy); c.close_path(); c.set_source_rgb(0.60,0.40,0.22); c.fill()
# lines of writing under compass
c.set_source_rgb(0.55,0.38,0.22); c.set_line_width(5)
for i,w in enumerate([120,95]):
    y=372+i*22; c.move_to(105,y); c.line_to(105+w,y); c.stroke()
# spine
c.set_source_rgb(0.42,0.20,0.09); c.set_line_width(7); c.move_to(256,150); c.line_to(256,430); c.stroke()
# ribbon bookmark
c.move_to(240,150); c.line_to(240,470); c.line_to(250,455); c.line_to(260,470); c.line_to(260,150); c.close_path()
c.set_source_rgb(0.85,0.70,0.36); c.fill()
surf.write_to_png('icon.png')
