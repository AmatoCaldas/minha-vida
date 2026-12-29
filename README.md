# Minha Vida

App pessoal para iPhone: organização, faculdade e TCC, OAB, saúde, cultura, finanças, escrita,
espiritualidade, viagens, vida pessoal, projetos e metas. Primeiro esboço (0.1).

- **Sem servidor e sem conta.** Tudo fica gravado no aparelho e funciona sem internet.
- **Sem custo.** Não usa App Store, API paga nem banco de dados na nuvem.
- **Site estático instalável (PWA).** A internet só é necessária para instalar e para receber versões novas.

## Rodar no computador

```powershell
npm install
npm run dev
```

| Comando | Para quê |
|---|---|
| `npm test` | testes das regras e do armazenamento |
| `npm run cobertura` | idem, com cobertura (regras e dados; as telas não têm teste automático) |
| `npm run build` | gera a pasta `dist/`, que é o app pronto |
| `npm run preview` | abre a `dist/` em `http://localhost:4173` |

## Colocar no iPhone

1. No iPhone, abrir **https://amatocaldas.github.io/minha-vida/** no **Safari**.
2. Tocar no **Menu da Página** (à esquerda do endereço) → **Compartilhar** → rolar até **Adicionar à Tela de Início**.
   Com as abas no layout Inferior ou Superior, o Compartilhar aparece direto. Se a opção faltar, está em **Editar Ações**, no fim da lista.
3. Usar sempre pelo ícone. O que for escrito na aba do Safari **não** vai junto para o app instalado.
4. Ajustes › **Restaurar backup** com `privado/dados-iniciais.json`, que traz os três livros da especificação.
   A pasta `privado/` fica fora do git.

Cuidados com os dados:

- Apagar o ícone apaga os dados. Fazer backup antes (Ajustes › Fazer backup, salvar no iCloud Drive).
- Mudar o endereço de hospedagem cria um armazenamento novo e vazio: backup no antigo, restaurar no novo.
- O arquivo de backup **não tem senha**. Guardar em lugar particular.

## Publicar uma versão nova

Cada envio para a `main` roda os testes, gera o app e publica no GitHub Pages (`.github/workflows/publicar.yml`).
Se um teste falhar, a versão anterior continua no ar. No iPhone, o app avisa e só troca quando você tocar em **Atualizar**.
O repositório é público: ele tem só o código. Dados, backups e a pasta `privado/` nunca entram nele.

## Trazer gastos do banco

Financeiro › **Trazer gastos do banco**. Não há conexão com banco nenhum: o app só lê arquivos escolhidos por você.

| Origem | Como chega | Pega |
|---|---|---|
| Avisos do banco | O Atalhos (iOS 27 ou mais novo) acrescenta cada notificação ao `gastos.txt` | compras, Pix e pagamentos que o banco notificar com valor |
| Apple Pay | Do iOS 17 ao 26, o Atalhos acrescenta cada compra por aproximação ao mesmo arquivo | só pagamentos feitos com o iPhone |
| Extrato ou fatura | Arquivo OFX ou CSV exportado no app do banco | tudo que passou pela conta ou pelo cartão |
| Texto colado | Copiar e colar um aviso ou SMS | um lançamento por linha |

O passo a passo do Atalhos está dentro do app, em Trazer gastos › **Como ligar a captura no iPhone**.
Cada notificação é uma linha neste formato:

```text
@@ data | app | título | corpo
```

Como a conferência decide:

- Reler o mesmo arquivo não repete nada, mesmo o que foi excluído depois.
- Mesmo valor com data próxima aparece em "Parece que já está aqui" e só entra se você tocar em "É outra".
- Pagamento de uma conta que estava a vencer dá baixa nela, em vez de criar outra despesa.
- A primeira parcela da fatura registra a compra inteira; as seguintes são reconhecidas como parte dela.
- Nome e categoria que você corrigir passam a valer para a mesma loja.
- Compra negada, estorno, saque, reserva e valor em outra moeda não entram sozinhos: aparecem com o motivo.

Ainda **não conferido num iPhone**: se o Atalhos grava o arquivo com o aparelho bloqueado e o texto real das
notificações de cada banco. Os formatos aceitos foram escritos a partir de modelos comuns, não de avisos reais.

## O que ficou de fora ou limitado

| Item da especificação | Situação | Motivo | Alternativa no app |
|---|---|---|---|
| Login | Não tem | Sem servidor não há contra o que autenticar | Bloqueio do iPhone; PIN local pode vir depois |
| Sincronização automática | Não tem | Exigiria servidor | Backup de um aparelho restaurado no outro: junta os dados, o mais recente vence |
| Notificação com o app fechado | Não tem | No iPhone depende de um servidor enviando | Lembretes ao abrir o app; envio de compromissos ao Calendário por arquivo `.ics` (é uma cópia, não acompanha mudanças) |
| Backup automático | Não tem | O app não grava sozinho no iCloud | Lembrete periódico e backup manual |
| Lançar gasto sem abrir o app | Não tem | O iPhone não deixa o Atalhos gravar dentro de um app da web | O Atalhos junta os avisos num arquivo e o app traz todos de uma vez |
| Open Finance | Não tem | Exige servidor e empresa autorizada | Avisos do banco e extrato em arquivo |
| Google Agenda | Não integra | Exige conta e autorização externa | Arquivo `.ics` |
| Tempo de tela do iPhone | Manual | A Apple não libera esse dado para apps web | Registro à mão |
| Tabela nutricional | Manual | Exigiria base externa | Itens favoritos reaproveitados nas refeições |
| Capas de livros e pôsteres | Manual | Exigiria base externa | Imagem escolhida na galeria |
| Exportar em PDF | Pela impressão | Evita uma biblioteca pesada | Imprimir › salvar em PDF; planilhas saem em CSV |
| Renomear ou excluir categoria criada | Não tem | Categoria é o texto usado nos registros | Editar os registros; sem uso, ela some da lista |
| Arrastar para reordenar | Não tem | Fica para uma próxima versão | Capítulos seguem o número informado |

Conferir também: a lista de disciplinas da OAB é uma sugestão e precisa ser comparada com o edital vigente.

## Regras de dinheiro

- Valores são guardados em centavos inteiros.
- Cada compra conta **uma vez** como consumo. Parcelada: a primeira no mês da compra, as outras nos seguintes.
- Pagar fatura, transferir e guardar em reserva mexem no saldo, mas não são gasto.
- Conta paga fora do vencimento sai do saldo no dia informado em "Paga em".

## Como o código está organizado

| Pasta | Conteúdo |
|---|---|
| `src/modelo` | o que cada área guarda: campos, títulos, validações |
| `src/regras` | cálculos puros (datas, finanças, estudos, metas, agenda) |
| `src/regras/captura` | leitura de notificações e extratos, categorias e conferência |
| `src/dados` | IndexedDB, lixeira, histórico, arquivos e backup |
| `src/ui` | peças de tela, formulários e gráficos |
| `src/telas` | as páginas |

Para criar uma lista nova, basta descrevê-la no arquivo da área em `src/modelo`. Formulário, listagem,
busca, lixeira e backup saem dessa descrição, sem migração de banco.
