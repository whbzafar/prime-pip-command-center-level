import {BookOpen, Film, GraduationCap, Layers, MonitorUp, Music2, AppWindow, Blocks, Sparkles} from 'lucide-react';
export const titles = {
  discovery:'Discovery Lab',car:'3D object studio',tools:'Tools', music:'Music player', projects:'Projects', launch:'Open an app', create:'Motion Studio', courses:'Lecture Studio',
  teach:'Teach & build', access:'Your terminal', video:'Lecture Studio',
};
export const cards = [
  ['discovery',Sparkles,'Turn a question into hypotheses, experiments and a prototype.'],
  ['projects',Blocks,'Make a website, game or app. Reopen projects and revise the code.'],
  ['music',Music2,'Play original tracks, audio files and YouTube videos.'],
  ['launch',AppWindow,'Launch Google, open web apps or connect a paired computer.'],
  ['car',Layers,'Describe an object, orbit the model and save a PNG.'],
  ['create',Layers,'Design a 3D cover and export video, PNG or sound.'],
  ['teach',MonitorUp,'Teach from a screen or course. Approve rules, then build an indicator or app.'],
  ['video',Film,'Analyze YouTube or a shared lecture, then build an indicator, bot, website, app or game.'],
  ['access',GraduationCap,'Check your access and jump to a feature.'],
] as const;

export function warmTool(key:string){
  const net=(navigator as any).connection
  if(net?.saveData||/2g/.test(net?.effectiveType))return
  const load=key==='teach'||key==='video'?import('./CourseMap'):key==='projects'?import('./PrimeProjects'):key==='create'?import('./PrimeMotion'):key==='car'?import('./MotorStudio'):null
  void load?.catch(()=>{})
}
