import {test,expect} from "bun:test";
import {arenaModeReady,arenaTimeLeft,arenaResult} from "../src/core/arena";
test("photo decks are not selectable before their verified minimum",()=>{
  expect(arenaModeReady(null,"capital",5)).toBe(false);
  expect(arenaModeReady({capital:195,street:49,scenic:999},"street",5)).toBe(false);
  expect(arenaModeReady({capital:195,street:49,scenic:999},"scenic",5)).toBe(false);
  expect(arenaModeReady({capital:195,street:202,scenic:1068},"scenic",20)).toBe(true);
  expect(arenaModeReady({capital:195,street:202,scenic:1068},"capital",20)).toBe(true);
});
test("server-clock countdown honors the shortened deadline and cannot be negative",()=>{
  const deadline=new Date(15000).toISOString();
  expect(arenaTimeLeft(deadline,0,0)).toBe(15);
  expect(arenaTimeLeft(deadline,1000,2000)).toBe(12);
  expect(arenaTimeLeft(deadline,0,16000)).toBe(0);
  expect(arenaTimeLeft(null,0,0)).toBe(0);
});
test("team verdict uses score or explicit server forfeit result",()=>{
  expect(arenaResult([25000,24000],0)).toBe("win");
  expect(arenaResult([25000,24000],1)).toBe("loss");
  expect(arenaResult([5,5],1)).toBe("draw");
  expect(arenaResult([10000,0],0,1)).toBe("loss");
  expect(arenaResult([10000,0],1,1)).toBe("win");
});
