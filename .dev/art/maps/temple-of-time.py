# Hero's Field Notes: the Temple of Time's inside (our own drawing, from Mark's video of the game; Mark approved Dec 25).
# 12 px a unit over world X 60..160, Z -55..-5 (the adult TimeTemple volume). Writes temple-of-time.png -> images/maps/.
import cairocffi as cairo, math
W,H=1200,600; S=12; X0,Z0=60,-55
P=lambda x,z:((x-X0)*S,(z-Z0)*S)
sf=cairo.ImageSurface(cairo.FORMAT_ARGB32,W,H); c=cairo.Context(sf)
FLOOR=(0.80,0.52,0.24); EDGE=(0.36,0.20,0.08); DARK=(0.55,0.33,0.14); RED=(0.62,0.16,0.12); STONE=(0.70,0.62,0.50); STONE2=(0.55,0.45,0.32)
def rect(x1,z1,x2,z2,fill,edge=EDGE,lw=6):
    a=P(x1,z1); b=P(x2,z2); c.rectangle(a[0],a[1],b[0]-a[0],b[1]-a[1])
    c.set_source_rgb(*fill); c.fill_preserve(); c.set_source_rgb(*edge); c.set_line_width(lw); c.stroke()
def poly(cx,cz,n,r,rot,fill,lw=5):
    x,z=P(cx,cz); c.new_path()
    for i in range(n): a=rot+i*2*math.pi/n; c.line_to(x+r*math.cos(a),z+r*math.sin(a))
    c.close_path(); c.set_source_rgb(*fill); c.fill_preserve(); c.set_source_rgb(*EDGE); c.set_line_width(lw); c.stroke()
def line(x1,z1,x2,z2,w,col=EDGE):
    c.move_to(*P(x1,z1)); c.line_to(*P(x2,z2)); c.set_source_rgb(*col); c.set_line_width(w); c.stroke()
rooms=[(64,-40,77,-28),(76,-51,131,-17),(130,-36,137,-32),(136,-46,156,-22)]
for r in rooms: rect(*r,EDGE,EDGE,16)
for r in rooms: rect(*r,FLOOR,FLOOR,0.1)
rect(130.8,-35.2,136.2,-32.8,(0.42,0.27,0.12),(0.42,0.27,0.12),0.1)   # the dark corridor
rect(77,-50,130,-44,DARK,DARK,0.1); rect(77,-24,130,-18,DARK,DARK,0.1)
for x in range(82,130,8):
    for z in (-44,-24):
        x_,z_=P(x,z); c.arc(x_,z_,13,0,2*math.pi); c.set_source_rgb(*EDGE); c.fill()
# pillars along the chamber's walls
for x in (140,146,152):
    for z in (-46,-22):
        x_,z_=P(x,z); c.rectangle(x_-16,z_-5,32,10); c.set_source_rgb(0.86,0.84,0.72); c.fill_preserve()
        c.set_source_rgb(*EDGE); c.set_line_width(2); c.stroke()
rect(65,-35.5,118,-32.5,RED,(0.40,0.09,0.07),2)                     # carpet
poly(123,-34,8,62,math.pi/8,STONE); x_,z_=P(123,-34); c.arc(x_,z_,34,0,2*math.pi); c.set_source_rgb(*STONE2); c.set_line_width(5); c.stroke()
rect(123.4,-35.2,124.8,-32.8,(0.62,0.58,0.52),EDGE,3)              # the tablet on the altar
for i in range(3): line(128.4+i*0.6,-36,128.4+i*0.6,-32,3)         # steps up to the door
for z1,z2 in ((-51,-35.5),(-32.5,-17)): line(130.6,z1,130.6,z2,14)  # the door's wall
rect(130.2,-35.5,131.0,-32.5,(0.45,0.40,0.34),EDGE,3)              # the Door of Time
poly(147,-34,6,64,0,STONE); poly(147,-34,6,40,0,STONE2,4)            # the pedestal's dais
rect(146.6,-34.4,147.4,-33.6,(0.30,0.27,0.24),EDGE,2)              # the pedestal
line(64,-36,64,-32,18,FLOOR)                                        # west doorway
sf.write_to_png("temple-of-time.png")
im=cairo.ImageSurface(cairo.FORMAT_ARGB32,W,H); d=cairo.Context(im); d.set_source_rgb(0.08,0.08,0.10); d.paint()
d.set_source_surface(sf); d.paint(); x,z=P(139,-34); d.arc(x,z,10,0,2*math.pi); d.set_source_rgb(0.2,0.9,1); d.fill()
im.write_to_png("preview.png")
