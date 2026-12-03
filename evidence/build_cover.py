"""Draw the atlas cover from Natural Earth land and the gazetteer of observed cities."""
import argparse, csv, json, math
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("land", type=Path, help="Natural Earth 1:50m GeoJSON, admin_0_countries")
    args = parser.parse_args()
    base = Path(__file__).resolve().parents[1]
    mask = Image.new("L", (2160,1080)); pen = ImageDraw.Draw(mask)
    def worldxy(lon,lat): return ((lon+180)*6,(90-lat)*6)
    for f in json.loads(args.land.read_text())["features"]:
        g = f["geometry"]
        for poly in (g["coordinates"] if g["type"]=="MultiPolygon" else [g["coordinates"]]):
            for i, ring in enumerate(poly): pen.polygon([worldxy(*p[:2]) for p in ring],fill=255 if i==0 else 0)
    land = np.asarray(mask)
    # Dark basemap for the interactive globe. No synthetic traffic, lights, or facilities.
    ocean = Image.new("RGB", mask.size, "#121c1d")
    surface = Image.composite(Image.new("RGB", mask.size, "#41463a"), ocean, mask)
    draw_world = ImageDraw.Draw(surface)
    for f in json.loads(args.land.read_text())["features"]:
        g = f["geometry"]
        for poly in (g["coordinates"] if g["type"]=="MultiPolygon" else [g["coordinates"]]):
            for ring in poly:
                draw_world.line([worldxy(*p[:2]) for p in ring],fill="#666552",width=1)
    for y in range(3, 1080, 5):
        for x in range(2+(y%2)*2, 2160, 5):
            if land[y,x]: draw_world.point((x,y),fill="#8b8269")
    surface.save(base/"assets/world-surface.webp",quality=88)
    W,H=880,460
    cx,cy,R=566,256,217
    lon0,lat0=math.radians(54),math.radians(45)
    def project(lon,lat):
        a,b=math.radians(lon)-lon0,math.radians(lat)
        X=math.cos(b)*math.sin(a);Y=math.cos(lat0)*math.sin(b)-math.sin(lat0)*math.cos(b)*math.cos(a)
        Z=math.sin(lat0)*math.sin(b)+math.cos(lat0)*math.cos(b)*math.cos(a)
        return (cx+R*X,cy-R*Y,Z)
    bg=Image.new("RGBA",(W,H));p=ImageDraw.Draw(bg)
    p.ellipse((cx-R,cy-R,cx+R,cy+R),fill=(14,18,18,254),outline=(111,105,79,210),width=1)
    def line(points,color):
        last=None
        for lon,lat in points:
            x,y,z=project(lon,lat)
            if z>=.015 and last:p.line((last,(x,y)),fill=color,width=1)
            last=(x,y) if z>=.015 else None
    for lon in range(-180,181,20):line([(lon,lat) for lat in range(-90,91)],(56,60,55,215))
    for lat in range(-75,76,15):line([(lon,lat) for lon in range(-180,181)],(56,60,55,215))
    for lat in np.arange(-83,85,1.0):
        N=int(355*math.cos(math.radians(lat)))
        for j in range(N):
            lon=(j+(int(lat*3)%2)*.48)/N*360-180
            x,y,z=project(lon,lat)
            if z<0 or not land[min(1079,int((90-lat)*6)),min(2159,int((lon+180)*6))]:continue
            val=.46+.47*z+.07*math.sin(math.radians(lon*2))
            r=1.36*(.4+.6*z)
            p.ellipse((x-r,y-r,x+r,y+r),fill=(int(201*val),int(175*val),int(126*val),252))
    glow=Image.new("RGBA",(W,H));g=ImageDraw.Draw(glow)
    with (base/"evidence/cities.csv").open() as f:
        for row in csv.DictReader(f):
            x,y,z=project(float(row["lon"]),float(row["lat"]))
            if z<=0:continue
            r=3.0
            g.ellipse((x-r*2,y-r*2,x+r*2,y+r*2),fill=(249,141,55,184))
            p.ellipse((x-r,y-r,x+r,y+r),fill=(255,180,90,255),outline=(255,225,164,255))
    bg=Image.alpha_composite(bg,glow.filter(ImageFilter.GaussianBlur(5)))
    bg.save(base/"assets/coverage.webp",quality=88)
if __name__=="__main__":main()
