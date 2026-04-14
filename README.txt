VERSÃO CORRIGIDA - CADASTRO E PRESENÇA POR JSONP

Por que esta versão existe:
- a versão anterior usava fetch() direto do navegador para o Apps Script
- isso pode falhar em publicação estática por causa de CORS
- esta versão usa chamada por script dinâmico, que costuma funcionar melhor com Apps Script publicado

ARQUIVOS:
- index.html
- style.css
- script.js
- manifest.json
- sw.js
- apps-script.gs
- icon-192.png
- icon-512.png

PASSO IMPORTANTE:
1. Abra sua planilha
2. Vá em Extensões > Apps Script
3. Apague o código atual
4. Cole ESTE novo apps-script.gs
5. Salve
6. Implante uma nova versão do Web App
7. Mantenha a mesma URL /exec

URL configurada:
https://script.google.com/macros/s/AKfycbyO2AkBJF4Q_zPVIHReXSwsfgpFSPqZDPZtKvCopo0CNKuBgqVrAi19ie4XVN20jO3H/exec
