import {cards,titles} from '../components/agent/PrimeCatalog'
import type {Topic} from './topicContent'
import type {PackLine} from '../data/urduPack'
type Tool=typeof cards[number][0]
export const agentLines:Record<Tool,[string,string]>={
  discovery:['Pehle sawaal ko aik test mein badalte hain.','پہلے سوال کو ایک ٹیسٹ میں بدلتے ہیں۔'],
  projects:['Ab website bana kar us ka naam aur theme badalte hain.','اب ویب سائٹ بنا کر اس کا نام اور تھیم بدلتے ہیں۔'],
  car:['Telescope ke parts jor kar model ko ghumate hain.','ٹیلی سکوپ کے پارٹس جوڑ کر ماڈل کو گھماتے ہیں۔'],
  create:['Isi model ki animation mein parts alag hote dekhein.','اسی ماڈل کی اینیمیشن میں پارٹس الگ ہوتے دیکھیں۔'],
  gesture:['Sample haath ke points se pinch aur release check karein.','سیمپل ہاتھ کے پوائنٹس سے پنچ اور ریلیز چیک کریں۔'],
  music:['Ab dhun banate hain. Ye us ki asli sound wave hai.','اب دھن بناتے ہیں۔ یہ اس کی اصلی ساؤنڈ ویو ہے۔'],
  video:['Video Lab ke liye pehle YouTube link check karte hain.','ویڈیو لیب کے لیے پہلے یوٹیوب لنک چیک کرتے ہیں۔'],
  launch:['Website kholne se pehle us ka address check karein.','ویب سائٹ کھولنے سے پہلے اس کا ایڈریس چیک کریں۔'],
  access:['Terminal ke public menu mein category dhoondein.','ٹرمینل کے پبلک مینیو میں کیٹیگری ڈھونڈیں۔']
}
export const demoOrder:Tool[]=['discovery','projects','car','create','gesture','music','video','launch','access']
export const agentTopic:Topic={
 id:'PRIME_AGENT',tab:'PRIME_AGENT',title:'Prime Agent',short:'Practical tool demonstrations',overview:'Build and edit a sample project, animate a 3D model and inspect the results.',
 features:demoOrder.map(k=>titles[k]+' · '+cards.find(([id])=>id===k)![2]),tags:['PrimeAgent','AITools']
}
export const agentPack={hook:['Prime Agent se kia bana sakte hain?','پرائم ایجنٹ سے کیا بنا سکتے ہیں؟'] as [string,string],
 parts:demoOrder.map((id):PackLine=>[titles[id],...agentLines[id]])}
