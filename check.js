const fs=require("fs"),vm=require("vm");
const file=process.argv[2]||"index(4).html";
const src=fs.readFileSync(file,"utf8");
const re=/<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
let m,n=0,bad=0;
while((m=re.exec(src))){
  if(/\bsrc\s*=/i.test(m[1]))continue;
  n++;
  const code=m[2];
  const startLine=src.slice(0,m.index+m[0].indexOf(code)).split("\n").length;
  try{new vm.Script(code,{filename:"block"+n});console.log("block "+n+"  OK    ("+code.split("\n").length+" lines)");}
  catch(e){
    bad++;
    const mm=/(?:block\d+|evalmachine\.<anonymous>):(\d+)/.exec(e.stack||"");
    const rel=mm?+mm[1]:null;
    console.log("block "+n+"  FAIL  "+e.message);
    if(rel){
      const abs=startLine+rel-1;
      console.log("  file line "+abs);
      const L=src.split("\n");
      for(let i=Math.max(0,abs-3);i<Math.min(L.length,abs+2);i++)
        console.log("  "+(i+1===abs?">":" ")+" "+(i+1)+" | "+L[i]);
    }
  }
}
console.log(n+" inline block(s), "+bad+" failing");
