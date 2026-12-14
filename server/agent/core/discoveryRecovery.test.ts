import {it,expect} from 'vitest';
import {ModelRouter} from './modelRouter';
import {primeModels,geminiAdapter} from './runtime';
import {experiment,localChallenge} from './discoveryLab';

it('reviews the trading example even after a model 404 and an empty answer',async()=>{
  const seen:string[]=[];
  const ai={models:{generateContent:async({model}:{model:string})=>{
    seen.push(model);
    if(seen.length===1) throw Error('404 model is no longer available to new users');
    return {text:seen.length===2?' ':'Compare delayed recall on new examples.'};
  }}};
  const router=new ModelRouter();
  for(const [id,tier] of primeModels)router.register(geminiAdapter(()=>ai,id,tier));
  const plan=experiment('trading',30);
  expect(plan).toMatchObject({field:'Education',method:'Inversion'});
  const result=await router.route({prompt:JSON.stringify(plan),difficulty:'normal'});
  expect(result.text).toContain('delayed recall');
  expect(seen).toHaveLength(3);
  expect(seen.join()).not.toContain('2.5-flash');
});
it('distinguishes an educational goal from trading research when offline',()=>{
  const review=localChallenge(experiment('trading',30));
  expect(review).toContain('Local checklist');
  expect(review).toContain('delayed recall');
  expect(localChallenge(experiment('trading',20))).toContain('slippage');
});
