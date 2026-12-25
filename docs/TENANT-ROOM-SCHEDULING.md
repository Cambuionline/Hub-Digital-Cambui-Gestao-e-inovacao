# Reservas empresariais de salas

As reservas são vinculadas à atividade e à organização. Gestores com permissão de sessões podem reservar e cancelar horários futuros. Inscritos confirmados com permissão de leitura podem consultar as reservas da atividade.

Os horários são informados no fuso de São Paulo. A reserva deve estar dentro das datas da atividade, no mesmo dia e durar até oito horas. Uma trava transacional por organização, sala e dia impede sobreposição de reservas. Sessões futuras devem ser canceladas antes do cancelamento da atividade. Sessões em andamento precisam terminar.

O fluxo agenda salas e registra auditoria. A interface reutiliza o componente de vídeo existente. O endpoint empresarial de tokens permanece desabilitado por padrão e exige habilitação explícita de `HUB_TENANT_VIDEO_ENABLED`, além da configuração LiveKit. Nenhum serviço foi habilitado nesta etapa. A concorrência das reservas e a transmissão precisam ser verificadas em ambiente autorizado.

Tokens empresariais têm validade máxima de cinco minutos, limitada ao término da sessão. A validade restringe novas conexões. Encerrar conexões já estabelecidas no horário de término ou após revogação exige controle do servidor LiveKit, ainda pendente de homologação.
