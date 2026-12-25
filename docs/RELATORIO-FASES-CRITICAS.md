# HUB Digital Cambuí — Relatório das fases críticas

## Agendamento local de encerramento

O endpoint autenticado mantém um cursor no Firestore e retoma salas vencidas após interrupções. Um trabalhador Docker local pode consultar o endpoint da prévia a cada cinco minutos. A disponibilidade depende da máquina, do Docker e da rede. O segredo fica na configuração sensível da prévia e no arquivo local protegido, fora do repositório. A produção requer configuração própria e uma validação operacional antes da promoção.

A tentativa de verificar a chamada a partir da máquina recebeu HTTP 302 da proteção da prévia do Vercel. O trabalhador não foi iniciado. A proteção não foi alterada. A validação adicional de recuperação local com navegador e emuladores excedeu 240 segundos e permanece inconclusiva.

## Correções adicionais

A página Gravações agora lista as cópias locais da conta no navegador, inclusive de atividades encerradas, e permite baixar os arquivos sem depender do bucket. Os clientes de vídeo recebem o horário final autorizado pelo servidor e desconectam ao atingir esse horário. A proteção depende do navegador em execução e do relógio local. O encerramento obrigatório no provedor ainda exige o agendador do servidor.

TypeScript, build de homologação e 85 testes passaram. A repetição do teste completo de gravação em navegador conectou o vídeo, mas excedeu o prazo antes de confirmar o início da gravação. A recuperação ponta a ponta continua sem confirmação nessa execução. Não houve provisionamento de serviços pagos nem promoção para produção.

## Agenda e reservas

Implementados paginação por data de criação, ordenação antes do limite, atualização periódica da primeira página e exibição de sala, horário de Brasília e acesso ao estúdio. A consulta exige perfil aprovado. A reserva e a publicação são gravadas na mesma transação. Cancelar uma reserva pela Agenda ou pelo painel de salas atualiza a sessão e a publicação em conjunto. Título e descrição vinculados podem ser editados com sincronização do título da sala.

O painel mantém a reconciliação de reservas antigas. A paginação carrega até 50 publicações por página. Após carregar páginas adicionais, use Atualizar agenda para consultar novas publicações.

## LiveKit

Na prévia anterior, o painel confirmou autenticação da API LiveKit. A homologação local confirmou quatro reservas simultâneas e identificadores de sala distintos. O teste de mídia sintética simultânea excedeu o prazo local. Continua necessária uma verificação real de áudio, vídeo, compartilhamento e reconexão em quatro salas.

O cancelamento tenta encerrar a sala no provedor. Falhas ficam marcadas para nova tentativa. O endpoint protegido /api/cron/close-live-rooms permite ao agendador existente encerrar sessões vencidas e repetir encerramentos pendentes. Ele exige CRON_SECRET e um agendamento operacional. Nenhum agendador foi contratado ou ativado. Sem execução regular, conexões já estabelecidas podem continuar após o término. Tokens emitidos antes do cancelamento podem permanecer válidos até expirar.

## Segurança

Testes locais de perfis bloqueados, regras Firestore, permissões de vídeo e concorrência passaram. A homologação sintética verificou que uma inscrição em uma sala não concede acesso a outra. A revisão não garante ausência de vulnerabilidades. Revisar regras e configuração efetivamente publicadas antes da produção.

## Gravações e acessibilidade

A navegação autenticada passou na verificação automatizada WCAG. A revisão manual continua necessária. O teste sintético conectou o vídeo, iniciou a gravação e confirmou o salvamento local. A recuperação pela biblioteca ainda não concluiu no navegador. O teste foi ajustado para abrir a biblioteca em outra aba do mesmo contexto. O armazenamento compartilhado exige bucket privado configurado e revisão de permissões, CORS, retenção e avisos de privacidade.

## Operação

Na consulta autenticada da prévia, o painel informou e-mail não configurado, zero agendas de backup e zero backups encontrados. Entrega de e-mail e restauração isolada permanecem pendentes. Confirmar permissões e configuração de cada ambiente. A revisão LGPD requer o responsável pela privacidade.

## Produção

Alterações destinadas à branch de desenvolvimento. Antes da promoção, concluir a homologação de mídia, gravações, restauração, acessibilidade manual e agendador. Preparar reversão da aplicação e dos dados. Nenhuma contratação ou promoção de produção foi realizada.
