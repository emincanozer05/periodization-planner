// Stand-in for MediaPipe in the browser tests: one runner whose contacts are known.
// Left foot on the ground in frames 30-61, 130-161, 230-261, right foot 80-111, 180-211.
module.exports = `
  export const FilesetResolver={forVisionTasks:async()=>({})};
  export class PoseLandmarker {
    static async createFromOptions(_,options) {
      if (!options.baseOptions.modelAssetPath.includes('pose_landmarker_heavy')) throw Error();
      return new PoseLandmarker();
    }
    detectForVideo(canvas,ms) {
      // Frames come in order, whatever rate the file claims.
      const i=this.i=(this.i??-1)+(canvas.width===320 && this.i!=null ? 4 : 1), x=60+i*2;
      const pt=(x,y,v=.98)=>({x:x/640,y:y/360,visibility:v});
      const p=Array.from({length:33},()=>pt(x,90));
      for(let k=0;k<2;k++) {
        const ground=k?[[0,15],[80,112],[180,212]]:[[0,5],[30,62],[130,162],[230,262]];
        const dy=Math.min(...ground.map(([a,b])=>Math.max(a-i,i-b+1,0)));
        const y=330-Math.min(65,dy*4), dx=x+(k?18:-18);
        // A foot stays where it was one frame after the landing, and is back under the body ten frames after toe-off.
        const on=ground.find(([a,b])=>i>=a && i<b), last=ground.filter(([,b])=>b<=i).pop();
        const fx=dx-2*(on ? Math.max(0,i-on[0]-1) : last ? (last[1]-last[0]-1)*Math.max(0,1-(i-last[1])/10) : 0);
        p[11+k]=pt(x+k*6,125); p[13+k]=pt(x+k*6+12,150); p[15+k]=pt(x+k*6+34,146); p[23+k]=pt(x+k*6,205);
        // The right knee is lost at the fourth toe-off.
        p[25+k]=pt(dx,245,k && i===212 ? .1 : .98); p[27+k]=pt(fx,y-15);
        p[29+k]=pt(fx-12,y-2); p[31+k]=pt(fx+14,y,i===80 ? .45 : .98);
      }
      return {landmarks:[p]};
    }
    close(){}
  }`;
