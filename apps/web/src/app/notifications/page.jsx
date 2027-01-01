export const dynamic = 'force-dynamic';
import { modulesEnabled } from "@/lib/participation/runtime";
import {notFound} from 'next/navigation';
import Hub from '@/components/communication/Hub';
export const metadata={referrer:'no-referrer',robots:{index:false,follow:false}};
export default function Page(){
  if(!modulesEnabled())notFound();
  return <Hub notifications/>;
}
