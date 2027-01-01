export const dynamic = 'force-dynamic';
import { modulesEnabled } from "@/lib/participation/runtime";
import {notFound} from 'next/navigation';
import Hub from '@/components/communication/Hub';
export const metadata={referrer:'no-referrer',robots:{index:false,follow:false}};
export default async function Page({params}){
  if(!modulesEnabled())notFound();
  const {path=[]}=await params;
  if(path.length>2||path[1]&&(path[0]!=='new'||!/^jn-[a-z0-9]{8}$/.test(path[1])))notFound();
  return <Hub segments={path}/>;
}
