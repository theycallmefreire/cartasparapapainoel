import { hashOf } from './places';

// Respostas do Papai Noel, mostradas a partir de 25/12 para quem escreveu.
// Cada carta recebe sempre a mesma mensagem (escolhida pelo id da carta).
// Não prometem presente: o site não sabe o que cada família vai poder dar.
const MESSAGES = [
  'Recebi a sua carta e li com muito carinho. Obrigado por me contar o que está no seu coração. Feliz Natal!',
  'Sua carta chegou ao Polo Norte direitinho! Os duendes até pararam o trabalho para ler. Que o seu Natal seja cheio de abraços.',
  'Que alegria receber notícias suas! Guardei a sua carta junto com as mais especiais deste ano. Feliz Natal!',
  'Li a sua carta perto da lareira, com um chocolate quente. Obrigado por escrever. Desejo um Natal lindo para você e sua família.',
  'As renas ficaram curiosas com a sua carta e eu contei tudo para elas. Feliz Natal, e continue sendo essa pessoa especial.',
  'Recebi! Foi uma das cartas mais bonitas que chegaram por aqui. Que o próximo ano traga coisas boas para você.',
  'Obrigado por lembrar de mim! Eu também lembro de você. Tenha um Natal cheio de paz, risadas e comida gostosa.',
  'Sua carta veio voando pelo correio aéreo do Polo Norte. Cheguei a sorrir lendo. Feliz Natal!',
  'Que bom saber de você este ano. O melhor presente é ter gente querida por perto. Aproveite cada momento do Natal.',
  'Os duendes pediram para eu dizer: sua carta foi lida, dobrada com cuidado e guardada. Feliz Natal!',
  'Ho ho ho! Sua carta chegou. Desejo que esta noite seja cheia de luz para você e para quem você ama.',
  'Recebi sua cartinha no meio da neve e ela esquentou o meu dia. Muito obrigado. Feliz Natal!',
  'Li cada palavra. Continue sonhando grande e cuidando de quem está ao seu lado. Feliz Natal!',
  'A Mamãe Noel leu sua carta comigo e gostou muito. Mandamos um abraço apertado. Feliz Natal!',
  'Sua carta está no meu mural, aqui no Polo Norte. Que o Natal traga alegria para a sua casa.',
  'Obrigado por escrever com tanto carinho. Um Natal feliz para você, e que o novo ano seja gentil.',
  'Recebi! As estrelas daqui do norte estavam bem brilhantes na noite em que sua carta chegou. Feliz Natal!',
  'Tudo o que você escreveu foi lido com atenção. Desejo um Natal tranquilo, cheio de amor e boas surpresas.',
];

export function santaReply(letterId: string): string {
  return MESSAGES[hashOf(letterId) % MESSAGES.length];
}

export function niceLine(count: number): string {
  if (count <= 0) return 'Sua carta foi lida aqui no Polo Norte.';
  if (count === 1) return '1 pessoa disse que você foi bonzinho este ano.';
  return `${count.toLocaleString('pt-BR')} pessoas disseram que você foi bonzinho este ano.`;
}
