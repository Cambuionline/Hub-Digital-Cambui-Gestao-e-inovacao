# Recuperação da fila de e-mails

As operações de inscrição, cancelamento e transferência da agenda legada registram a mensagem pendente na mesma transação da alteração. A criação na fila não envia e-mail.

O gestor pode recolocar na fila uma falha confirmada, até o limite de três tentativas. O envio continua exigindo uma ação explícita e a configuração do provedor. Respostas ambíguas, falhas de rede e mensagens presas em `sending` exigem conferência no provedor antes de qualquer ação adicional. A interface não reenvia esses casos automaticamente.

O identificador da mensagem é usado como chave de idempotência no provedor. A retenção dessa chave depende do provedor. A operação de recuperação e a entrega real ainda precisam de homologação autorizada.
