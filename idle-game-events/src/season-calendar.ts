export const seasonCalendar = {
 newYear:{startMonth:12,startDay:18,endMonth:1,endDay:14},
 weekOrder:['aurora','abyss','forge','nebula','treasure','rift','mind'] as const,
 factionStats:.15,ssrWeight:2,treasureDrop:2,treasureAfk:2,
 riftReward:1.5,mindCap:.05,mindReward:1.5,
 holidayAfk:2,holidayLogin:200,holidayTower:1.5,sleepPoints:2,
 advent:[
  {crystals:200,items:{'capsule-8':1}},{crystals:0,items:{ticket:1}},
  {crystals:300,items:{}},{crystals:0,items:{'gear-box-epic':1}},
  {crystals:0,items:{'capsule-24':1}},{crystals:0,items:{ticket:2}},
  {crystals:500,items:{'gear-box-epic':1}},{crystals:0,items:{'capsule-24':1,ticket:1}},
  {crystals:600,items:{}},{crystals:0,items:{'gear-box-legendary':1}},
  {crystals:0,items:{ticket:3}},{crystals:800,items:{'capsule-24':1}},
  {crystals:0,items:{ticket:5}},{crystals:1000,items:{'ssr-token':1}},
 ] as {crystals:number;items:Record<string,number>}[],
}
