import { describe, expect, it } from "vitest";
import { cover, pinch } from "./gestureStage";
import { cards, titles } from "./PrimeCatalog";
import { primeIntent } from "../../utils/primeIntent";

describe("Gesture AI", () => {
  it("registers the same tool for voice and menu access", () => {
    expect(primeIntent("open gesture ai")).toEqual({kind:"workspace", request:{page:"gesture"}});
    const names=cards.map(([key])=>titles[key]);
    expect(names).toContain("Gesture AI");
    expect(names.join(" ")).not.toMatch(/teach|lecture|mt5|connection provider/i);
  });
  it("maps a landscape camera into the visible portrait crop", () => {
    expect(cover(360,720,1280,720)).toEqual({x:-460,y:0,w:1280,h:720});
    expect(cover(960,540,640,480)).toEqual({x:0,y:-90,w:960,h:720});
  });
  it("does not drop a grabbed object when fingers jitter", () => {
    const p=Array.from({length:21},()=>({x:0,y:0}));
    p[17].x=.2;
    p[8].x=.05;
    expect(pinch(p,1,false)).toBe(true);
    p[8].x=.09;
    expect(pinch(p,1,true)).toBe(true);
    expect(pinch(p,1,false)).toBe(false);
    p[8].x=.16;
    expect(pinch(p,1,true)).toBe(false);
  });
});
