# Fase 1 — Arquitetura multiempresa e governança (v0.1)

**Status:** especificação inicial para revisão multidisciplinar; não habilita funcionalidades nem altera produção.
**Base auditada:** branch `feat/admin-security-phase2`, dezembro de 2026.

## 1. Decisões de arquitetura propostas
- Identidade única em Firebase Auth (`uid`); um usuário pode integrar múltiplas empresas. A associação é específica por tenant e não concede privilégios globais.
- `platform_admin` é função global separada de `tenant_owner` e das funções operacionais. A claim legada `admin` continua reconhecida **somente durante a migração**; não deve ser estendida a administradores empresariais.
- Cada dado empresarial deve possuir um tenant proprietário; registros públicos são projeções publicadas explicitamente, não cópias integrais de dados internos.
- Autorização no servidor por `uid + tenantId + membership.status + permission + resource.tenantId`; nunca aceitar `tenantId` ou `role` do cliente como prova de autorização.
- A plataforma oferece quatro salas privadas e um auditório principal (quinto ambiente), cada sessão com tenant, políticas de acesso e roomName LiveKit isolados. Auditório é **requisito futuro**, não funcionalidade existente.
- Isolamento lógico padrão; isolamento dedicado para clientes enterprise somente após avaliação técnica, contratual e de custos.

## 2. Modelo de dados alvo (proposta)
- `users/{uid}`: identidade pública mínima, status global, preferências; sem cargos empresariais globais.
- `tenants/{tenantId}`: tipo, nome, status, plano, configurações e ownerUid.
- `tenants/{tenantId}/members/{uid}`: role, status, permissionsOverrides, invitedBy, createdAt, revokedAt.
- `tenants/{tenantId}/activities/{activityId}`: tipo, visibilidade, agenda, estado, capacidade, createdBy.
- `tenants/{tenantId}/sessions/{sessionId}`: activityId, roomId, acesso, capacidade, horários, estado, LiveKit roomName.
- `tenants/{tenantId}/enrollments/{enrollmentId}`: activityId, uid, status, consentimentos aplicáveis.
- `tenants/{tenantId}/conversations/{conversationId}` e `.../messages/{messageId}`: participantes e ACLs por tenant.
- `tenants/{tenantId}/auditLogs/{eventId}`: ator, ação, recurso, tenant, timestamp e resultado; escrita servidor.
- `platform/auditLogs/{eventId}`: eventos de administração global, sem conteúdo privado desnecessário.
- Projeções públicas em coleções separadas, com campos explicitamente permitidos.

**IDs e índices:** definir índices compostos por tenant e filtros de estado/tempo; usar IDs opacos. Não usar nomes de empresas ou e-mails como chaves de segurança. Todas as consultas precisam de limites/paginação e testes de isolamento.

## 3. Papéis e limites
| Papel | Escopo | Permissões-base propostas |
|---|---|---|
| ADM global | plataforma | gerenciar tenants, políticas, planos, auditoria; acesso excepcional a dados privados mediante justificativa auditável |
| Proprietário | tenant | gerir membros, cargos, configurações e plano do próprio tenant |
| Coordenador | tenant/atividade | agenda, projetos, cursos, eventos e moderação delegada |
| Gerente | tenant | operações, equipes e relatórios operacionais |
| Financeiro | tenant | cobranças e relatórios financeiros, sem permissão automática sobre conversas |
| MKT | tenant | campanhas e publicações aprovadas, sem acesso automático a dados financeiros |
| Comercial | tenant | leads, propostas e atividades comerciais autorizadas |
| Atendimento | tenant | tickets, inscrições e suporte estritamente necessários |
| Participante/instrutor/moderador | atividade | permissões temporárias, vinculadas à sessão |

**Princípios:** negar por padrão, menor privilégio, segregação de funções, MFA para funções críticas, revogação imediata verificada no backend. Acesso global a dados pessoais não deve ser indiscriminado: trilha de auditoria, finalidade e necessidade.

## 4. Matriz de isolamento (critérios de aceite)
1. Usuário A, membro de T1 e T2, muda de contexto sem receber dados de T1 em respostas de T2.
2. Usuário B, sem vínculo com T1, recebe 403/404 para leitura, edição, exportação, chat, presença e arquivos de T1.
3. Coordenador T1 não consegue alterar papéis, inscrições ou agenda de T2, mesmo modificando parâmetros da requisição.
4. Gerente T1 não acessa registros financeiros ou mensagens privadas sem permissão explícita.
5. Revogação de vínculo bloqueia tokens antigos nas APIs imediatamente após persistência, independentemente de claims antigas.
6. Convites, links compartilhados e publicações públicas expõem somente os campos autorizados.
7. Cada sala/sessão tem controle de ingresso próprio; token LiveKit de uma sessão não autoriza outra.
8. Backups, exportações, logs e notificações não misturam tenants.

## 5. Inventário inicial do legado e plano de migração
| Legado observado | Situação | Migração planejada |
|---|---|---|
| `users` e Firebase Auth | identidade e aprovação globais | manter UID; introduzir memberships sem sobrescrever perfis |
| `organizations` | proprietário `ownerUid`, revisão | mapear organização aprovada para tenant com reconciliação de duplicidades |
| `connections` e subcoleção `messages` | networking entre pessoa e organização | distinguir networking público de conversa privada empresarial |
| `hub_announcements` | agenda/publicações globais | classificar como HUB/global ou vinculadas a tenant antes da migração |
| `hub_enrollments` | chave `announcementId_uid` | mapear para atividade/tenant preservando inscrição e status |
| `hub_live_rooms` e `hub_live_sessions` | quatro salas, sessões sem tenant obrigatório | vincular a tenant e manter compatibilidade temporária com URLs e IDs |
| `hub_live_presence`, `attendance`, `verified_attendance` | três fontes de presença | definir fonte canônica, reconciliação e política de duração |
| `hub_admin_messages` | mensagens gestor-participante | manter canal de suporte global separado de chats empresariais |
| `hub_email_outbox`, `auditLogs` | filas e logs | etiquetar tenant, preservar auditoria e impedir vazamento entre contextos |

**Plano sem perda de dados:** (A) inventariar documentos/índices/regras e estabelecer backup verificado; (B) criar modelo e testes em Emulator; (C) dual-read controlado por feature flag e reconciliação de IDs; (D) backfill idempotente com relatórios de contagem e amostras; (E) canário em Preview; (F) ativar por tenant; (G) desativar legado somente após validação e janela de rollback. Não executar backfill em produção sem autorização específica.

## 6. Segurança, LGPD e operação
- Mapear controlador/operador por fluxo, finalidade, base legal, prazo de retenção, direitos dos titulares e suboperadores (Firebase, LiveKit, Vercel, e-mail).
- Dados de gravações, imagem, voz, chats e presença: avisos e bases legais específicos; não presumir que consentimento seja sempre a base legal correta.
- Segredos apenas em ambientes de servidor; logs sem tokens, credenciais ou conteúdo pessoal desnecessário.
- Definir RPO/RTO, backup testado, resposta a incidentes, limites de custo por tenant, observabilidade e SLA por plano.
- Verificar tratamento tributário, termos comerciais, cobrança e faturamento antes de vender assinaturas.

## 7. Entregáveis e gates da Fase 1
- [x] Especificação inicial de arquitetura e papéis registrada em GitHub.
- [x] Inventário preliminar das coleções encontradas no código.
- [x] Critérios de isolamento definidos.
- [ ] Levantamento dos dados reais e índices implantados no Firebase (requer acesso autorizado).
- [ ] Revisão formal CTO/DBA/Cyber/Backend/Frontend/QA/LGPD/ADM/MKT/Contabilidade/Jurídico/Audiovisual.
- [ ] ADRs aprovadas para identidade, tenancy, salas e auditório, retenção e cobrança.
- [ ] Plano de testes e migração assinado; estimativas de custo e capacidade validadas.

**Não concluído:** não houve migração de banco, alteração de regras, ativação de novos papéis, deploy ou testes de isolamento reais nesta etapa.
