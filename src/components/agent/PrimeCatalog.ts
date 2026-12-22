import {Hand, GraduationCap, Layers, Film, Music2, AppWindow, Blocks, Sparkles} from 'lucide-react';
export const titles = {
  car:'3D object studio',tools:'Tools', music:'Music player', projects:'Projects', launch:'Open an app',  courses:'Tools',
  teach:'Screen sharing', access:'Your terminal', video:'Video Lab',
};
export const cards = [
  ['video',Film,'Study video and sound from YouTube, Drive or a clip. Build from reviewed notes.'],
  ['projects',Blocks,'Make a website, game or app. Reopen projects and revise the code.'],
  ['music',Music2,'Play original tracks, audio files and YouTube videos.'],
  ['launch',AppWindow,'Launch Google, open web apps or connect a paired computer.'],
  ['car',Layers,'Describe an object, orbit the model and save a PNG.'],
  ['access',GraduationCap,'Check your access and jump to a feature.'],
] as const;

export function warmTool(key:string){
  const net=(navigator as any).connection
  if(net?.saveData||/2g/.test(net?.effectiveType))return
  const load=key==='video'?import('./CourseMap'):key==='projects'?import('./PrimeProjects'):key==='car'?import('./MotorStudio'):null
  void load?.catch(()=>{})
}
