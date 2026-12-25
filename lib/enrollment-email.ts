import 'server-only';
import {FieldValue,type Transaction} from 'firebase-admin/firestore';
import {adminDb} from '@/lib/firestore-admin';
export type EnrollmentEmailKind='registered'|'waitlisted'|'cancelled'|'transferred';
const validEmail=(v:string)=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)&&v.length<=254;
export function enqueueEnrollmentEmail(tx:Transaction,args:{kind:EnrollmentEmailKind;announcementId:string;userUid:string;email:string|null|undefined;title:unknown;targetAnnouncementId?:string}){
 if(!args.email||!validEmail(args.email))return;
 const title=typeof args.title==='string'?args.title.replace(/[\r\n\u0000-\u001F]/g,' ').trim().slice(0,160)||'atividade do HUB':'atividade do HUB';
 const label:Record<EnrollmentEmailKind,string>={registered:'Inscrição confirmada',waitlisted:'Lista de espera',cancelled:'Inscrição cancelada',transferred:'Transferência para nova turma'};
 const detail:Record<EnrollmentEmailKind,string>={registered:'Sua inscrição foi confirmada.',waitlisted:'Sua solicitação está na lista de espera.',cancelled:'Sua inscrição foi cancelada.',transferred:'Sua vaga foi confirmada em uma nova turma.'};
 const ref=adminDb().collection('hub_email_outbox').doc();
 tx.create(ref,{kind:args.kind,announcementId:args.announcementId,targetAnnouncementId:args.targetAnnouncementId??null,userUid:args.userUid,to:args.email,subject:label[args.kind]+' — '+title,text:detail[args.kind]+'\nAtividade: '+title+'\nAcesse sua Agenda no HUB Digital Cambuí para consultar os detalhes.',status:'pending',attempts:0,createdAt:FieldValue.serverTimestamp()});
}
