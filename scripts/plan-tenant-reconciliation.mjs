import {readFile} from 'node:fs/promises';
import {reconcileOrganizations} from '../lib/tenant-reconciliation.ts';

try{
 const file=process.argv[2];
 if(!file)throw Error('Informe o caminho de um arquivo JSON de entrada.');
 const data=JSON.parse(await readFile(file,'utf8'));
 console.log(JSON.stringify(reconcileOrganizations(data),null,2));
}catch(error){
 console.error(error instanceof SyntaxError?'JSON inválido.':error instanceof Error&&error.code?'Não foi possível ler o arquivo.':error instanceof Error?error.message:'Falha na simulação.');
 process.exitCode=1;
}
