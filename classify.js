'use strict';
// A statement describes the metadata, never a verdict on the pixels.
function classify(r){
 const c=r.claims,s=new Set(c.signs),reasons=[],apps=new Set(c.tools),warnings=[];
 const both=[...r.fields,...c.rows];
 let params=false,weak=false;
 for(const [key,value] of both){
  const v=String(value);
  if(/^(software|softwareagent|xmp · creatortool|ferramenta|gerador|iptc · software)$/i.test(key))apps.add(v);
  if(/não legíveis|não interpretado|texto comprimido/i.test(v))warnings.push('Leitura limitada em '+key);
  if(/parameters|workflow|prompt|comfyui|comment|comentário|description|descrição|settings/i.test(key)){
   const hits=[...new Set([...v.matchAll(/\b(steps|sampler|cfg scale|seed|model hash|denoising strength|sampler_name|scheduler|negative prompt|cfg)\b["']?\s*:/ig)].map(m=>m[1].toLowerCase()))];
   const workflow=/"class_type"\s*:\s*"(KSampler|CLIPTextEncode|CheckpointLoaderSimple|VAEDecode)/i.test(v);
   if(workflow||hits.length>=3){params=true;s.add(workflow?'Fluxo de geração com nós de IA':'Parâmetros de geração · '+hits.join(', '))}
   else if(hits.length||/^(prompt|workflow|parameters)\b/i.test(key))weak=true
  }
  if(/^(description|descrição|comment|comentário|XMP · Description)$/i.test(key)){
   const m=v.match(/^(created|generated|edited) (by|with) (Google Generative AI|Gemini|Adobe Firefly|OpenAI|DALL[·-]E|Midjourney|Stable Diffusion)\b/i);
   if(m)s.add(m[0])
  }
 }
 const list=[...s],generated=list.some(x=>/^(trainedAlgorithmicMedia|syntheticImage|(?:created|generated) (by|with) )/i.test(x)),edited=list.some(x=>/^(compositeWithTrainedAlgorithmicMedia|compositeSynthetic|edited (by|with) )/i.test(x));
 if(c.limited)warnings.push('Credenciais interpretadas parcialmente');
 if(r.unknown.length)warnings.push('Blocos não reconhecidos ou preservados');
 if(c.present&&!list.length&&!c.tools.length&&c.rows.length<=1)warnings.push('Manifesto sem declarações legíveis');
 if(weak&&!list.length)warnings.push('Parâmetros insuficientes para classificar');
 if(both.some(row=>String(row[1]).length>=500)||r.fields.length>=240)warnings.push('Valores ou campos abreviados');
 let label='Sem indícios de IA nos campos lidos',confidence='Sem declaração';
 if(generated&&edited)label='Há declarações de geração e edição com IA';
 else if(edited)label='Composição ou edição com IA declarada';
 else if(generated)label='Geração por IA declarada';
 else if(params)label='Possível geração por IA';
 else if(list.length)label='Processamento algorítmico indicado';
 else if(warnings.length)label='Análise inconclusiva';
 else if(c.present)label='Credenciais presentes sem declaração de IA';
 if(generated||edited)confidence='Declaração explícita nos campos';
 else if(list.length)confidence='Indício contextual';
 else if(warnings.length)confidence='Inconclusiva';
 if(apps.size&&!list.length)reasons.push('O nome do software, isoladamente, não comprova uso de IA.');
 if(list.length)reasons.push('Os campos podem referir-se à imagem ou a componentes usados na edição.');
 Object.assign(c,{signs:list,label,confidence,apps:[...apps],warnings:[...new Set(warnings)],reasons});
}
