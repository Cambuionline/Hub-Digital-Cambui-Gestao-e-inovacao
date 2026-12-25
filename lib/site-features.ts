import type {Feature} from '@/lib/site-settings';
const routes:readonly [string,Feature][]=[
 ['/conexoes-empresariais','memberNetwork'],['/conexoes','memberNetwork'],
 ['/api/member-directory','memberNetwork'],['/api/member-network','memberNetwork'],
 ['/api/tenant-connections','memberNetwork'],['/api/connections','organizationDirectory'],
 ['/diretorio','organizationDirectory'],['/api/directory','organizationDirectory'],
 ['/atividades','businessAgenda'],['/agenda','businessAgenda'],['/api/tenant-activities','businessAgenda'],
 ['/api/tenant-enrollments','businessAgenda'],['/api/enrollments','businessAgenda'],['/api/tenant-sessions','businessAgenda'],
 ['/api/live-registrations','businessAgenda'],
 ['/mensagens','messaging'],['/api/messages','messaging'],['/api/tenant-chat','messaging'],
 ['/api/tenant-connection-messages','messaging'],['/salas','video'],['/api/tenant-video-token','video'],
 ['/gravacoes','video'],['/api/live-recordings','video'],['/api/live-video/token','video'],['/api/live-video/chat','video'],['/api/live-video/attendance','video']
];
export function featureForPath(path:string):Feature|null{
 return routes.find(([prefix])=>path===prefix||path.startsWith(prefix+'/'))?.[1]??null;
}
