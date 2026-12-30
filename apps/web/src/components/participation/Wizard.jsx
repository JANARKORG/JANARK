"use client";
import { Editor } from "@/components/communication/Editor";
import {useState} from 'react';
import {field,heading,Button,primary} from './Participation';
import catalogue from '@/lib/participation/communities.json';
import events from '@/lib/participation/events.json';

export default function Wizard({group,confirm,draft,places}){
  const [step,setStep]=useState(0);
  const [values,setValues]=useState(draft?.data??(group?{
    category:'health',membership:'open',scope:'none',place:'',purpose:'interest',
    rules:'Be respectful. No harassment, impersonation, spam, private information or unlawful content. Provide evidence for claims.'
  }:{registration:'none',claimStatus:'unknown',format:'volunteer',provenance:'citizen'}));
  const sensitive=['demonstration','sit-in','march','vigil','strike','movement','accountability','rights'].includes(values.format);
  function control(name,label,options,optional=false){
    const attrs={className:field,value:values[name]??'',required:!optional,onChange:e=>{
      const value=e.target.value;
      setValues(v=>({...v,[name]:value,...(name==='place'?{scope:places.find(p=>p.id===value)?.level||'none'}:{}),
        ...(name==='format'?{registration:'none'}:{})}));
    }};
    return <label key={name} className="block space-y-1"><span className="text-sm font-semibold">{label}{optional?' (optional)':''}</span>
      {options==='long'?['purpose','description'].includes(name)?<Editor {...attrs} rows={4}/>:<textarea {...attrs} rows={4}/>:typeof options==='object'?<select {...attrs}>
        {Object.entries(options).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>:<input {...attrs} type={options||'text'}/>}
    </label>;
  }
  const choices=a=>Object.fromEntries(a.map(k=>[k,k.replaceAll('-',' ')]));
  function action(action){confirm(action==='submit'?'Submit for independent review':'Save this draft',{action,id:draft?.id,version:draft?.version,data:values,confirmed:true})}
  return <form className="space-y-4" onSubmit={e=>{e.preventDefault();if(step<2)setStep(step+1);else action('submit')}}>
    <p className="text-sm text-muted">An independent reviewer checks your submission before it becomes public.</p>
    <p className="text-xs uppercase tracking-widest">Step {step+1} of 3</p>
    <h1 className={heading}>{['Basics',group?'Membership and rules':'Participation and safety','Review your submission'][step]}</h1>
    {step===0&&(group?<>{control('name','Community name')}{control('description','Description','long')}
      {control('purpose','Purpose',choices(catalogue.purposes))}{control('category','Category',catalogue.categories)}
      {control('place','Place',{'':'Not location-based',...Object.fromEntries(places.map(p=>[p.id,p.name+' · '+p.level]))},true)}</>:
      <>{control('title','Event title')}{control('format','Event type',events.formats)}
        {control('purpose','Purpose','long')}{control('demands','Public demands','long',true)}{control('authorities','Relevant authorities','text',true)}
        {control('provenance','Listing type',{'citizen':'Citizen organiser','external':'External public listing','verified-organisation':'Verified organisation'})}
        {control('startsAt','Starts · IST','datetime-local')}{control('endsAt','Ends · IST','datetime-local')}{control('publicArea','Public meeting area · no private addresses')}</>)}
    {step===1&&(group?<>{control('membership','Membership',{open:'Open',approval:'Approval required'})}{control('rules','Community rules','long')}</>:
      <>{control('guidelines','Participation guidelines','long')}{control('accessibility','Accessibility')}{control('safety','Safety guidance')}
        {control('claimStatus','Permission or notification claim',choices(events.claimStates))}{control('source','Public source for the claim or listing','url',true)}
        {control('advisory','Advisory information','long',true)}
        {sensitive?<p>This gathering is open to discovery without registration. Janark will not collect attendance.</p>:control('registration','Registration',{none:'No registration',open:'Open registration',approval:'Organiser approval'})}
        {values.registration!=='none'&&control('capacity','Capacity','number',true)}
      </>)}
    {step===2&&<>
      <dl className="divide-y divide-line">{Object.entries(values).map(([k,v])=>v&&<div key={k} className="py-2"><dt className="text-xs uppercase text-muted">{k}</dt><dd>{v}</dd></div>)}</dl>
      <p>Peaceful advocacy and criticism are welcome. No party campaigning, candidate promotion, electoral fundraising, violence, unlawful activity, threats, harassment, impersonation or private participant details.</p>
      <label className="block"><input type="checkbox" required/> I accept responsibility for this submission and the platform rules.</label>
    </>}
    <div className="flex flex-wrap gap-2">{step>0&&<Button onClick={()=>setStep(step-1)}>Back</Button>}
      {step===2&&<Button onClick={()=>action('save')}>Save draft</Button>}<button className={primary}>{step===2?'Submit for review':'Continue'}</button></div>
  </form>;
}
