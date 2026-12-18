import {BookOpen, Film, GraduationCap, Layers, MonitorUp, Music2, AppWindow, Blocks, Sparkles} from 'lucide-react';
export const titles = {
  discovery:'Discovery Lab',car:'3D object studio',tools:'Tools', music:'Music player', projects:'Projects', launch:'Open an app', create:'Motion Studio', courses:'PDF & transcript quizzes',
  teach:'Teach & build', access:'Your terminal', video:'Video study & strategy builder',
};
export const cards = [
  ['discovery',Sparkles,'Turn a question into hypotheses, experiments and a prototype.'],
  ['projects',Blocks,'Make a website, game or app. Reopen projects and revise the code.'],
  ['music',Music2,'Play original tracks, audio files and YouTube videos.'],
  ['launch',AppWindow,'Launch Google, open web apps or connect a paired computer.'],
  ['car',Layers,'Describe an object, orbit the model and save a PNG.'],
  ['create',Layers,'Design a 3D cover and export video, PNG or sound.'],
  ['teach',MonitorUp,'Teach from a screen or course. Approve rules, then build an indicator or app.'],
  ['courses',BookOpen,'Study documents and transcripts, then take a quiz.'],
  ['video',Film,'Analyze a public YouTube video or turn notes into an app.'],
  ['access',GraduationCap,'Check your access and jump to a feature.'],
] as const;
