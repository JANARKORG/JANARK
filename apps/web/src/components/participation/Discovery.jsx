import {IconSearch} from "../Icons";

export function Search({placeholder,...props}){
  return <label className="flex min-w-0 flex-1 items-center gap-3 rounded-xl border border-line bg-background px-4 focus-within:border-navy">
    <IconSearch className="h-5 w-5 shrink-0 text-muted"/>
    <input type="search" className="min-h-12 w-full min-w-0 text-base" aria-label={placeholder} placeholder={placeholder} {...props}/>
  </label>
}

export function Empty({children}){
  return <div className="civic-cover text-sm leading-6" role="status">{children}</div>
}

export function Select({label,options,...props}){
  return <select aria-label={label} {...props}><option value="">{label}</option>
    {Object.entries(options).map(([key,name])=><option key={key} value={key}>{name}</option>)}
  </select>
}
