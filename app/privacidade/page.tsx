'use client';
import Link from 'next/link';
import {ManagedHeading,useSiteSettings} from '@/components/site-presentation';
export default function Privacy(){const settings=useSiteSettings();return <main className="admin-shell"><section className="admin-panel">
 <ManagedHeading page="privacidade"/><p style={{whiteSpace:'pre-wrap'}}>{settings.privacyNotice||'Consulte a administração do HUB para informações sobre o tratamento de dados pessoais.'}</p>
 {settings.privacyContact&&<p>Contato de privacidade <a href={'mailto:'+settings.privacyContact}>{settings.privacyContact}</a></p>}
 <Link href="/">Voltar ao início</Link></section></main>;}
