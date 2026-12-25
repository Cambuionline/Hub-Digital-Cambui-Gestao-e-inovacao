import Link from 'next/link';
import {ManagedBanner,ManagedLogo,ManagedText} from '@/components/site-presentation';
import type {HomeText} from '@/lib/site-settings';
const areas:{title:HomeText;intro:HomeText;icon:string}[]=[
 {title:'entrepreneurTitle',intro:'entrepreneurIntro',icon:'🚀'},
 {title:'investorTitle',intro:'investorIntro',icon:'🤝'},
 {title:'institutionTitle',intro:'institutionIntro',icon:'🏛️'},
 {title:'mentorTitle',intro:'mentorIntro',icon:'💡'}
];
export default function Home(){return <div className="site">
 <header className="topbar"><Link href="/" className="brand"><ManagedLogo fallback={<span className="brand-mark">C</span>}/><span>HUB Digital <strong>Cambuí</strong></span></Link>
 <nav aria-label="Navegação principal"><a href="#ecossistema">Ecossistema</a><a href="#oportunidades">Oportunidades</a><a href="#sobre">Sobre o HUB</a></nav>
 <Link href="/login" className="button button-small">Acessar plataforma</Link></header>
 <main><section className="hero"><ManagedBanner page="home"/><div className="hero-glow"/><div className="hero-inner">
 <span className="eyebrow"><ManagedText field="eyebrow"/></span><h1><ManagedText field="title"/> <em><ManagedText field="emphasis"/></em></h1>
 <p><ManagedText field="intro"/></p><div className="hero-actions"><Link href="/login" className="button">Entrar no HUB <span aria-hidden>↗</span></Link><a className="button button-outline" href="#ecossistema">Conhecer o ecossistema</a></div>
 <p className="hero-note">Plataforma em implantação · funcionalidades liberadas por etapas</p></div><div className="orb orb-one"/><div className="orb orb-two"/></section>
 <section id="ecossistema" className="section"><div className="section-heading"><span className="eyebrow dark">QUEM SE CONECTA</span><h2><ManagedText field="ecosystemTitle"/></h2><p><ManagedText field="ecosystemIntro"/></p></div>
 <div className="area-grid">{areas.map(a=><article className="area-card" key={a.title}><span className="area-icon" aria-hidden>{a.icon}</span><h3><ManagedText field={a.title}/></h3><p><ManagedText field={a.intro}/></p></article>)}</div></section>
 <section id="oportunidades" className="feature-band"><div><span className="eyebrow">EM DESENVOLVIMENTO</span><h2><ManagedText field="opportunityTitle"/></h2><p><ManagedText field="opportunityIntro"/></p></div><Link href="/login" className="button button-light">Conhecer acesso inicial</Link></section>
 <section id="sobre" className="section about"><span className="eyebrow dark">PROPÓSITO</span><h2><ManagedText field="aboutTitle"/></h2><p><ManagedText field="aboutIntro"/></p></section></main>
 <footer className="footer"><strong>HUB Digital Cambuí</strong><span>Gestão &amp; Inovação · Plataforma em desenvolvimento</span><Link href="/privacidade">Privacidade</Link></footer>
 </div>;}
