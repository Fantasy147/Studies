STUDYFORGE MOBILE — PROJECTO ANDROID

Esta pasta contém um projecto Android Studio que empacota o StudyForge V10 dentro de uma app Android. A interface e os ficheiros CSS/JS foram mantidos e adaptados para ecrãs móveis (navegação inferior e controlos maiores). O conteúdo é servido dentro de WebView através de WebViewAssetLoader (origem HTTPS local), para melhor compatibilidade com APIs e segurança do WebView.

IMPORTANTE: este ZIP é o projecto Android, não um APK compilado. Não foi possível compilar o APK neste ambiente porque não há Android SDK/Gradle instalados.

COMPILAR O APK (computador com Android Studio):
1. Instala/abre Android Studio.
2. File > Open e escolhe a pasta StudyForge_AndroidProject.
3. Espera o Gradle Sync. Se solicitado, instala Android SDK Platform 35 e Build Tools.
4. Build > Build Bundle(s) / APK(s) > Build APK(s).
5. O APK debug estará em app/build/outputs/apk/debug/app-debug.apk. Copia para o Android e instala.

INCLUÍDO
- StudyForge V10 com biblioteca, importação TXT/MD/PDF/DOCX, gerador tradicional offline, flashcards, histórico, estatísticas e revisão inteligente.
- Layout responsivo para telefone.
- Armazenamento local WebView.
- IA configurável por endpoint compatível com OpenAI Chat Completions (Internet, modelo, chave API); não inclui chave e o fornecedor pode cobrar.
- Seleção de documentos usando o picker Android.

IA E SEGURANÇA
A IA remota exige Internet, uma API key e um fornecedor compatível. A chave fica no armazenamento local da aplicação. Não partilhes o aparelho ou o projeto com a chave guardada. Um endpoint HTTPS é obrigatório. Para IA offline real no Android seria necessária uma implementação com modelo local móvel, que não está incluída.

COMPILAR SEM INSTALAR ANDROID STUDIO (BUILD NA NUVEM)\nFoi adicionada a workflow .github/workflows/build-apk.yml para compilar o APK no GitHub Actions.
1. Cria uma conta GitHub, se ainda não tiver, e um repositório novo.
2. Envia (upload) todos os ficheiros desta pasta para o repositório, mantendo a pasta .github/workflows.
3. No repositório, abre Actions > Build StudyForge APK > Run workflow.
4. Aguarda a execução terminar com sucesso.
5. Abre a execução concluída e descarrega o artifact chamado StudyForge-debug-apk.
6. Dentro do artifact ZIP estará app-debug.apk. Transfere o APK para o Android e instala-o.
O APK gerado é debug, para instalação pessoal. Esta workflow não cria APK de release assinado.


VERSÃO 10.1 — IA LOCAL INTEGRADA (ANDROID)

- Inclui motor llama.cpp Android via AAR (Maven Central), para execução de GGUF no próprio dispositivo.
- Modelo selecionado: Qwen2.5 0.5B Instruct Q4_K_M, cerca de 490 MB (download inicial, não incluído no APK).
- O modelo é descarregado a partir do Hugging Face para armazenamento privado da aplicação.
- O download é verificado com SHA-256 antes de ser considerado instalado.
- A geração local usa o modelo no telefone e não requer API key ou conexão Internet após o modelo instalado.
- No ecrã Preparar sessão, a secção “IA local no telemóvel” permite descarregar, verificar estado e ativar a IA local.
- O checkbox de IA local selecionado faz o botão “Gerar com IA” usar a inferência local; caso contrário, usa a configuração de API online.
- O gerador tradicional offline continua disponível.

Avisos e limitações:
- Download de modelo com cerca de 490 MB; requer Internet e pelo menos 800 MB livres para descarregar.
- O modelo 0.5B é mais leve, mas continua a usar RAM e bateria. Em telemóveis com pouca RAM a geração pode ser lenta ou a app pode encerrar.
- O motor AAR desta integração disponibiliza ABI arm64-v8a, pelo que a compilação é direcionada para telemóveis Android ARM64.
- A integração foi preparada, mas não foi compilada/testada num dispositivo nesta sessão (Android SDK/Gradle local não estão disponíveis). O workflow GitHub Actions fará a validação de compilação; a geração de IA deverá ser testada no telemóvel.
- A versão da biblioteca llama-android é 0.1.1. Consulte o README e a licença da dependência.

INTEGRACAO IA LOCAL - PASSOS PARA USAR
1. Instala a versão Android compilada pelo GitHub Actions.
2. Importa um ficheiro na Biblioteca e toca em Criar exercícios.
3. Na preparação da sessão, abre “IA local no telemóvel”.
4. Confirma o download (cerca de 490 MB); descarrega com Wi-Fi e mantém o StudyForge aberto.
5. O download é verificado automaticamente por hash. Se a verificação falhar, o ficheiro incompleto é eliminado.
6. Quando aparecer “Modelo instalado”, ativa “Usar IA local nesta sessão” e toca “Gerar com IA”.
7. O modo IA local limita a geração a 5 perguntas por sessão nesta versão para reduzir a possibilidade de respostas truncadas. A geração tradicional offline continua disponível.

Modelo: Qwen2.5 0.5B Instruct GGUF Q4_K_M (Hugging Face oficial).
Download: https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF
O download valida o tamanho mínimo esperado e a assinatura de cabeçalho GGUF; nesta versão não há verificação SHA-256.
Motor Android: llama.cpp via AAR dev.ffmpegkit-maintained:llama-android:0.1.1 (Maven Central).
Licenças: a biblioteca llama-android é publicada sob MIT; o modelo Qwen3 está indicado como Apache-2.0 no repositório de modelo.


CORRECAO WORKFLOW GITHUB ACTIONS
Workflow atualizado para instalar pacotes Android SDK válidos via setup-android (sem pacote obsoleto tools), e gerar APK debug sem keystore/secrets. Artifact esperado: app-debug.apk.


ATUALIZACAO V11 — IA LOCAL LEVE
- Substituído o Qwen3 1.7B (~1,28 GB) por Qwen2.5 0.5B Instruct Q4_K_M (~490 MB).
- Contexto de inferência reduzido para 2048 tokens e 2 threads para limitar pressão de memória.
- Geração local limitada a 5 perguntas por sessão para melhorar a estabilidade e reduzir a resposta truncada.
- Download valida tamanho mínimo e cabeçalho GGUF.
- APK versionCode 12 / versionName 11.0-light-ai.
- Os ficheiros JavaScript passaram verificação de sintaxe. A compilação APK ainda precisa ser confirmada no GitHub Actions.
