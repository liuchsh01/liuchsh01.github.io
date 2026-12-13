#!/usr/bin/env bash

set -u

group="${1:-all}"
failures=0

fail() {
  printf 'FAIL: %s\n' "$1"
  failures=$((failures + 1))
}

check_file() {
  if [[ ! -f "$1" ]]; then
    fail "missing file $1"
  fi
}

check_contains() {
  local file="$1"
  local pattern="$2"
  local label="$3"
  if [[ ! -f "$file" ]] || ! rg -q --fixed-strings -- "$pattern" "$file"; then
    fail "$label"
  fi
}

check_not_contains() {
  local file="$1"
  local pattern="$2"
  local label="$3"
  if [[ -f "$file" ]] && rg -q -- "$pattern" "$file"; then
    fail "$label"
  fi
}

check_tool_page() {
  local directory="$1"
  check_file "$directory/index.html"
  check_file "$directory/style.css"
  check_file "$directory/script.js"
  check_contains "$directory/index.html" '../../assets/css/theme.css' "$directory must load the shared theme"
  check_contains "$directory/index.html" '../../assets/icons/toolbox-mark.svg' "$directory must load the shared favicon"
  check_contains "$directory/index.html" '<meta name="theme-color" content="#2563eb"' "$directory must declare the default cloud theme color"
  check_contains "$directory/index.html" '../../assets/js/common.js' "$directory must load common.js"
  check_not_contains "$directory/index.html" 'assets/js/common.js" defer' "$directory must initialize the saved theme before first paint"
  check_not_contains "$directory/index.html" '<(script|link|img|source|audio|video)[^>]+(src|href)="https?://' "$directory must not load runtime files from external URLs"
  check_contains "$directory/index.html" '../../index.html' "$directory must link back to the homepage"
  check_contains "$directory/index.html" 'lang="zh-CN"' "$directory must declare zh-CN"
  check_not_contains "$directory/index.html" 'on(click|input|change|submit)=' "$directory must not use inline event handlers"
}

check_absent() {
  if [[ -e "$1" ]]; then
    fail "legacy root tool file must be removed: $1"
  fi
}

check_home() {
  check_file 'assets/css/theme.css'
  check_file 'assets/js/common.js'
  check_file 'assets/js/home.js'
  check_file 'assets/icons/toolbox-mark.svg'
  check_contains 'index.html' './assets/icons/toolbox-mark.svg' 'homepage must load the shared favicon'
  check_contains 'index.html' '<meta name="theme-color" content="#2563eb"' 'homepage must declare the default cloud theme color'
  check_contains 'index.html' './assets/css/theme.css' 'homepage must load the shared theme'
  check_contains 'index.html' './assets/js/home.js' 'homepage must load category tab behavior'
  check_not_contains 'index.html' '<(script|link|img|source|audio|video)[^>]+(src|href)="https?://' 'homepage must not load runtime files from external URLs'
  check_contains 'index.html' 'data-theme-select' 'homepage missing theme selector'
  check_contains 'index.html' '<option value="cloud">云端清蓝（默认）</option>' 'homepage must list cloud as the first default theme'
  check_contains 'index.html' 'role="tablist"' 'homepage missing tool category tabs'
  check_contains 'index.html' 'id="toolGrid"' 'homepage missing tool category panel'
  check_not_contains 'index.html' 'assets/js/common.js" defer' 'homepage must initialize the saved theme before first paint'
  check_contains 'index.html' '实用工具集' 'homepage must identify the toolbox'
  check_contains 'index.html' './tools/20260807_multiline-calculator/' 'homepage missing multiline calculator link'
  check_contains 'index.html' './tools/20260311_rsa-encrypt/' 'homepage missing RSA link'
  check_contains 'index.html' './tools/20250127_annual-bonus-tax/' 'homepage missing annual bonus tax link'
  check_contains 'index.html' './tools/20251222_word-filter/' 'homepage missing word filter link'
  check_contains 'index.html' './tools/20260810_multi-timezone-clock/' 'homepage missing multi-timezone clock link'
  check_contains 'index.html' './tools/20260810_hash-generator/' 'homepage missing hash generator link'
  check_contains 'index.html' './tools/20260928_bcrypt-tool/' 'homepage missing Bcrypt tool link'
  check_contains 'index.html' './tools/20260810_random-password-generator/' 'homepage missing random password generator link'
  check_contains 'index.html' './tools/20260917_secret-key-generator/' 'homepage missing secret key generator link'
  check_contains 'index.html' './tools/20260810_json-formatter/' 'homepage missing JSON formatter link'
  check_contains 'index.html' './tools/20260810_timestamp-converter/' 'homepage missing timestamp converter link'
  check_contains 'index.html' './tools/20260811_token-inspector/' 'homepage missing token inspector link'
  check_contains 'index.html' './tools/20260811_image-converter/' 'homepage missing image converter link'
  check_contains 'index.html' './tools/20261213_mp3-compressor/' 'homepage missing MP3 compressor link'
  check_contains 'index.html' './tools/20260811_encoding-converter/' 'homepage missing encoding converter link'
  check_contains 'index.html' './tools/20260928_url-codec/' 'homepage missing URL codec link'
  check_contains 'index.html' './tools/20260811_uuid-ulid-generator/' 'homepage missing UUID/ULID generator link'
  check_contains 'index.html' './tools/20260811_regex-tester/' 'homepage missing regex tester link'
  check_contains 'index.html' './tools/20260811_text-diff/' 'homepage missing text diff link'
  check_contains 'index.html' './tools/20260811_cron-expression-tool/' 'homepage missing Cron expression tool link'
  check_contains 'index.html' './tools/20260811_json-yaml-converter/' 'homepage missing JSON/YAML converter link'
  check_contains 'index.html' './tools/20260811_qr-code-tool/' 'homepage missing QR code tool link'
  check_contains 'index.html' './tools/20260811_ipv4-subnet-calculator/' 'homepage missing IPv4 subnet calculator link'
  check_contains 'index.html' './tools/20260811_ip-info-lookup/' 'homepage missing IP info lookup link'
  check_contains 'index.html' './tools/20260811_sql-formatter/' 'homepage missing SQL formatter link'
  check_contains 'index.html' './tools/20260811_text-list-organizer/' 'homepage missing text list organizer link'
  check_not_contains 'index.html' 'on(click|input|change|submit)=' 'homepage must not use inline event handlers'
}

check_image_converter() {
  local directory='tools/20260811_image-converter'
  check_tool_page "$directory"
  check_file "$directory/image-core.js"
  check_contains "$directory/index.html" 'id="imageInput"' 'image converter missing file input'
  check_contains "$directory/index.html" 'multiple' 'image converter must support multiple files'
  check_contains "$directory/index.html" 'id="outputFormat"' 'image converter missing output format selector'
  check_contains "$directory/index.html" 'id="widthInput"' 'image converter missing width input'
  check_contains "$directory/index.html" 'id="heightInput"' 'image converter missing height input'
  check_contains "$directory/index.html" 'id="keepAspect"' 'image converter missing aspect-ratio control'
  check_contains "$directory/index.html" 'id="qualityInput"' 'image converter missing quality control'
  check_contains "$directory/index.html" 'id="backgroundColor"' 'image converter missing JPEG background color'
  check_contains "$directory/index.html" 'id="convertImages"' 'image converter missing conversion control'
  check_contains "$directory/index.html" 'id="resultList"' 'image converter missing result list'
  check_contains "$directory/image-core.js" 'calculateOutputDimensions' 'image converter missing dimension calculation core'
  check_contains "$directory/image-core.js" 'shareAspectRatio' 'image converter missing batch aspect-ratio comparison'
  check_contains "$directory/image-core.js" 'normalizeLinkedResizeRequest' 'image converter missing linked resize normalization'
  check_contains "$directory/script.js" 'createImageBitmap' 'image converter missing local image decoding'
  check_contains "$directory/script.js" 'canvas.toBlob' 'image converter missing Canvas encoding'
  check_contains "$directory/script.js" 'URL.createObjectURL' 'image converter missing local preview/download URLs'
  check_contains "$directory/script.js" 'syncAspectDimensions' 'image converter missing linked aspect-ratio inputs'
  check_contains "$directory/style.css" 'isolation: isolate' 'image converter preview must not cover result controls'
  check_not_contains "$directory/script.js" 'innerHTML' 'image converter must render file data safely'
}

check_mp3_compressor() {
  local directory='tools/20261213_mp3-compressor'
  check_tool_page "$directory"
  check_file "$directory/mp3-core.js"
  check_file "$directory/worker.js"
  check_file "$directory/vendor/lame-1.2.1.min.js"
  check_file "$directory/vendor/LICENSE-lamejs-1.2.1.txt"
  check_file "$directory/vendor/README.md"
  check_contains "$directory/index.html" './vendor/lame-1.2.1.min.js' 'MP3 compressor must load local lamejs 1.2.1'
  check_contains "$directory/index.html" 'id="audioInput"' 'MP3 compressor missing file input'
  check_contains "$directory/index.html" 'multiple' 'MP3 compressor must support multiple files'
  check_contains "$directory/index.html" 'id="demoAudioButton"' 'MP3 compressor missing demo MP3 generator control'
  check_contains "$directory/index.html" 'id="bitrateSelect"' 'MP3 compressor missing bitrate selector'
  check_contains "$directory/index.html" 'id="channelSelect"' 'MP3 compressor missing channel selector'
  check_contains "$directory/index.html" 'id="sampleRateSelect"' 'MP3 compressor missing sample rate selector'
  check_contains "$directory/index.html" 'id="suffixInput"' 'MP3 compressor missing filename suffix input'
  check_contains "$directory/index.html" 'id="compressButton"' 'MP3 compressor missing compress control'
  check_contains "$directory/index.html" 'id="cancelButton"' 'MP3 compressor missing cancel control'
  check_contains "$directory/index.html" 'id="progressBar"' 'MP3 compressor missing progress indicator'
  check_contains "$directory/index.html" 'id="resultList"' 'MP3 compressor missing result list'
  check_contains "$directory/mp3-core.js" 'resolveEncodingParams' 'MP3 compressor missing parameter resolution core'
  check_contains "$directory/mp3-core.js" 'sniffAudioHeaderBuffer' 'MP3 compressor missing audio header sniffer'
  check_contains "$directory/mp3-core.js" 'encodePcmToMp3Buffer' 'MP3 compressor missing PCM-to-MP3 encoding core'
  check_contains "$directory/script.js" 'decodeAudioData' 'MP3 compressor missing Web Audio decoding'
  check_contains "$directory/script.js" 'new Worker' 'MP3 compressor must use a worker for background encoding'
  check_contains "$directory/script.js" 'URL.createObjectURL' 'MP3 compressor missing local preview/download URLs'
  check_contains "$directory/worker.js" 'lame-1.2.1.min.js' 'MP3 worker missing local lamejs bundle'
  check_not_contains "$directory/script.js" 'innerHTML' 'MP3 compressor must render file data safely'
  check_not_contains "$directory/mp3-core.js" 'eval\(|new Function' 'MP3 compressor must not execute dynamic code'
}

check_encoding_converter() {
  local directory='tools/20260811_encoding-converter'
  check_tool_page "$directory"
  check_file "$directory/encoding-core.js"
  check_contains "$directory/index.html" 'data-codec="base64"' 'encoding converter missing Base64 mode'
  check_contains "$directory/index.html" 'data-codec="url"' 'encoding converter missing URL mode'
  check_contains "$directory/index.html" 'data-codec="html"' 'encoding converter missing HTML mode'
  check_contains "$directory/index.html" 'id="sourceInput"' 'encoding converter missing input textarea'
  check_contains "$directory/index.html" 'id="resultOutput"' 'encoding converter missing output textarea'
  check_contains "$directory/index.html" 'id="encodeButton"' 'encoding converter missing encode control'
  check_contains "$directory/index.html" 'id="decodeButton"' 'encoding converter missing decode control'
  check_contains "$directory/index.html" 'id="copyOutput"' 'encoding converter missing copy control'
  check_contains "$directory/encoding-core.js" 'TextEncoder' 'encoding converter must encode Base64 as UTF-8'
  check_contains "$directory/encoding-core.js" 'encodeURIComponent' 'encoding converter missing URL component encoding'
  check_contains "$directory/encoding-core.js" 'encodeHtmlEntities' 'encoding converter missing HTML entity encoding'
  check_not_contains "$directory/script.js" 'innerHTML' 'encoding converter must not inject user output as HTML'
}

check_json_yaml_converter() {
  local directory='tools/20260811_json-yaml-converter'
  check_tool_page "$directory"
  check_file "$directory/json-yaml-core.js"
  check_file "$directory/vendor/js-yaml-4.1.0.min.js"
  check_file "$directory/vendor/LICENSE-js-yaml-4.1.0.txt"
  check_file "$directory/vendor/README.md"
  check_contains "$directory/index.html" './vendor/js-yaml-4.1.0.min.js' 'JSON/YAML converter must load local js-yaml 4.1.0'
  check_contains "$directory/index.html" 'id="directionSelect"' 'JSON/YAML converter missing direction selector'
  check_contains "$directory/index.html" 'id="sourceInput"' 'JSON/YAML converter missing source input'
  check_contains "$directory/index.html" 'id="resultOutput"' 'JSON/YAML converter missing result output'
  check_contains "$directory/index.html" 'id="convertButton"' 'JSON/YAML converter missing convert control'
  check_contains "$directory/index.html" 'id="copyButton"' 'JSON/YAML converter missing copy control'
  check_contains "$directory/index.html" 'id="downloadButton"' 'JSON/YAML converter missing download control'
  check_contains "$directory/json-yaml-core.js" 'convertJsonToYaml' 'JSON/YAML converter missing JSON to YAML core'
  check_contains "$directory/json-yaml-core.js" 'convertYamlToJson' 'JSON/YAML converter missing YAML to JSON core'
  check_not_contains "$directory/script.js" 'innerHTML' 'JSON/YAML converter must not inject user content as HTML'
  check_not_contains "$directory/json-yaml-core.js" 'eval\(|new Function' 'JSON/YAML converter must not execute input'
}

check_qr_code_tool() {
  local directory='tools/20260811_qr-code-tool'
  check_tool_page "$directory"
  check_file "$directory/qr-core.js"
  check_file "$directory/qrcode-loader.js"
  check_file "$directory/vendor/qrcode-1.5.4.esm.js"
  check_file "$directory/vendor/dijkstrajs-1.0.3.esm.js"
  check_file "$directory/vendor/jsqr-1.4.0.js"
  check_file "$directory/vendor/LICENSE-qrcode-1.5.4.txt"
  check_file "$directory/vendor/LICENSE-dijkstrajs-1.0.3.txt"
  check_file "$directory/vendor/LICENSE-jsqr-1.4.0.txt"
  check_file "$directory/vendor/README.md"
  check_contains "$directory/qrcode-loader.js" './vendor/qrcode-1.5.4.esm.js' 'QR tool must load its local qrcode 1.5.4 ESM build'
  check_contains "$directory/qrcode-loader.js" 'window.qrCodeDependency' 'QR tool must expose a generator dependency promise'
  check_not_contains "$directory/qrcode-loader.js" 'https?://' 'QR loader must not import qrcode from an external URL'
  check_contains "$directory/vendor/qrcode-1.5.4.esm.js" './dijkstrajs-1.0.3.esm.js' 'Local qrcode bundle must import local dijkstrajs'
  check_contains "$directory/index.html" './vendor/jsqr-1.4.0.js' 'QR tool must load local jsQR 1.4.0'
  check_contains "$directory/index.html" 'id="qrContent"' 'QR tool missing content input'
  check_contains "$directory/index.html" 'id="qrCanvas"' 'QR tool missing QR canvas'
  check_contains "$directory/index.html" 'id="downloadQr"' 'QR tool missing PNG download control'
  check_contains "$directory/index.html" 'id="qrImageInput"' 'QR tool missing image input'
  check_contains "$directory/index.html" 'id="scanButton"' 'QR tool missing scan control'
  check_contains "$directory/index.html" 'id="scanResult"' 'QR tool missing scan result'
  check_contains "$directory/script.js" 'createImageBitmap' 'QR tool missing local image decoding'
  check_contains "$directory/script.js" 'window.qrCodeDependency' 'QR tool must wait for its ESM generator dependency'
  check_contains "$directory/script.js" 'window.jsQR' 'QR tool missing QR recognition'
  check_not_contains "$directory/script.js" 'innerHTML' 'QR tool must not inject QR content as HTML'
}

check_ipv4_subnet_calculator() {
  local directory='tools/20260811_ipv4-subnet-calculator'
  check_tool_page "$directory"
  check_file "$directory/ipv4-core.js"
  check_contains "$directory/index.html" 'id="addressInput"' 'IPv4 calculator missing address input'
  check_contains "$directory/index.html" 'id="prefixInput"' 'IPv4 calculator missing prefix input'
  check_contains "$directory/index.html" 'id="subnetForm"' 'IPv4 calculator missing calculation form'
  check_contains "$directory/index.html" 'id="copyResults"' 'IPv4 calculator missing copy control'
  check_contains "$directory/ipv4-core.js" 'calculateSubnet' 'IPv4 calculator missing subnet calculation core'
  check_contains "$directory/ipv4-core.js" 'prefixFromMask' 'IPv4 calculator missing dotted-mask support'
  check_not_contains "$directory/script.js" 'innerHTML' 'IPv4 calculator must render results safely'
}

check_ip_info_lookup() {
  local directory='tools/20260811_ip-info-lookup'
  check_tool_page "$directory"
  check_file "$directory/ip-core.js"
  check_contains "$directory/index.html" 'id="ipInput"' 'IP lookup missing IP input'
  check_contains "$directory/index.html" 'id="currentIp"' 'IP lookup missing current-IP control'
  check_contains "$directory/index.html" 'value="ipwhois" checked' 'IP lookup must enable IPWhois by default'
  check_contains "$directory/index.html" 'value="geojs" checked' 'IP lookup must enable GeoJS by default'
  check_contains "$directory/index.html" 'value="dbip" checked' 'IP lookup must enable DB-IP by default'
  check_contains "$directory/index.html" 'value="ripestat" checked' 'IP lookup must enable RIPEstat by default'
  check_contains "$directory/index.html" 'value="ipinfo"' 'IP lookup missing IPinfo source'
  check_contains "$directory/index.html" 'id="ipinfoToken"' 'IP lookup missing optional IPinfo token input'
  check_contains "$directory/index.html" 'id="summaryGrid"' 'IP lookup missing aggregate result grid'
  check_contains "$directory/index.html" 'id="sourceGrid"' 'IP lookup missing provider result grid'
  check_contains "$directory/ip-core.js" 'normalizeProviderResponse' 'IP lookup missing provider normalization core'
  check_contains "$directory/script.js" 'Promise.all' 'IP lookup must query providers concurrently'
  check_contains "$directory/script.js" 'AbortController' 'IP lookup missing request timeout handling'
  check_not_contains "$directory/script.js" 'innerHTML' 'IP lookup must render remote data safely'
}

check_sql_formatter() {
  local directory='tools/20260811_sql-formatter'
  check_tool_page "$directory"
  check_file "$directory/sql-core.js"
  check_file "$directory/vendor/sql-formatter-15.8.2.min.js"
  check_file "$directory/vendor/LICENSE-sql-formatter-15.8.2.txt"
  check_file "$directory/vendor/README.md"
  check_contains "$directory/index.html" './vendor/sql-formatter-15.8.2.min.js' 'SQL formatter must load local sql-formatter 15.8.2'
  check_contains "$directory/index.html" 'id="languageSelect"' 'SQL formatter missing dialect selector'
  check_contains "$directory/index.html" 'id="sqlInput"' 'SQL formatter missing SQL input'
  check_contains "$directory/index.html" 'id="sqlOutput"' 'SQL formatter missing SQL output'
  check_contains "$directory/index.html" 'id="formatSql"' 'SQL formatter missing format control'
  check_contains "$directory/index.html" 'id="minifySql"' 'SQL formatter missing minify control'
  check_contains "$directory/index.html" 'id="copySql"' 'SQL formatter missing copy control'
  check_contains "$directory/sql-core.js" 'minifySql' 'SQL formatter missing local minify core'
  check_not_contains "$directory/script.js" 'innerHTML' 'SQL formatter must not inject SQL as HTML'
  check_not_contains "$directory/sql-core.js" 'eval\(|new Function' 'SQL formatter must not execute SQL input'
}

check_text_list_organizer() {
  local directory='tools/20260811_text-list-organizer'
  check_tool_page "$directory"
  check_file "$directory/text-list-core.js"
  check_contains "$directory/index.html" 'id="sourceList"' 'text list organizer missing source list'
  check_contains "$directory/index.html" 'id="deduplicate"' 'text list organizer missing deduplication control'
  check_contains "$directory/index.html" 'id="sortMode"' 'text list organizer missing sort selector'
  check_contains "$directory/index.html" 'id="linePrefix"' 'text list organizer missing prefix input'
  check_contains "$directory/index.html" 'id="listA"' 'text list organizer missing list A'
  check_contains "$directory/index.html" 'id="listB"' 'text list organizer missing list B'
  check_contains "$directory/index.html" 'id="setOperation"' 'text list organizer missing set-operation selector'
  check_contains "$directory/index.html" 'id="copyOrganizeResult"' 'text list organizer missing copy control'
  check_contains "$directory/text-list-core.js" 'organizeLines' 'text list organizer missing organizer core'
  check_contains "$directory/text-list-core.js" 'performSetOperation' 'text list organizer missing set-operation core'
  check_not_contains "$directory/script.js" 'innerHTML' 'text list organizer must render results safely'
}

check_identifier_generator() {
  local directory='tools/20260811_uuid-ulid-generator'
  check_tool_page "$directory"
  check_file "$directory/identifier-core.js"
  check_contains "$directory/index.html" 'value="uuid-v4" checked' 'identifier generator must default to UUID v4'
  check_contains "$directory/index.html" 'value="uuid-v7"' 'identifier generator missing UUID v7 option'
  check_contains "$directory/index.html" 'value="ulid"' 'identifier generator missing ULID option'
  check_contains "$directory/index.html" 'id="identifierCount"' 'identifier generator missing count input'
  check_contains "$directory/index.html" 'id="letterCase"' 'identifier generator missing letter-case selector'
  check_contains "$directory/index.html" 'id="includeHyphens"' 'identifier generator missing UUID hyphen option'
  check_contains "$directory/index.html" 'id="copyAll"' 'identifier generator missing copy-all control'
  check_contains "$directory/index.html" 'id="downloadResults"' 'identifier generator missing download control'
  check_contains "$directory/identifier-core.js" 'generateUuidV4' 'identifier generator missing UUID v4 core'
  check_contains "$directory/identifier-core.js" 'generateUuidV7' 'identifier generator missing UUID v7 core'
  check_contains "$directory/identifier-core.js" 'generateUlid' 'identifier generator missing ULID core'
  check_contains "$directory/identifier-core.js" 'getRandomValues' 'identifier generator must use cryptographic randomness'
  check_not_contains "$directory/script.js" 'innerHTML' 'identifier generator must render results safely'
}

check_regex_tester() {
  local directory='tools/20260811_regex-tester'
  check_tool_page "$directory"
  check_file "$directory/regex-core.js"
  check_contains "$directory/index.html" 'id="patternInput"' 'regex tester missing pattern input'
  check_contains "$directory/index.html" 'id="testText"' 'regex tester missing test text input'
  check_contains "$directory/index.html" 'value="g" checked' 'regex tester must enable global matching by default'
  check_contains "$directory/index.html" 'value="i"' 'regex tester missing ignore-case flag'
  check_contains "$directory/index.html" 'value="m"' 'regex tester missing multiline flag'
  check_contains "$directory/index.html" 'value="s"' 'regex tester missing dot-all flag'
  check_contains "$directory/index.html" 'value="u"' 'regex tester missing Unicode flag'
  check_contains "$directory/index.html" 'id="highlightOutput"' 'regex tester missing highlight output'
  check_contains "$directory/index.html" 'id="matchList"' 'regex tester missing capture details'
  check_contains "$directory/index.html" 'id="replacementOutput"' 'regex tester missing replacement preview'
  check_contains "$directory/index.html" 'id="copyReplacement"' 'regex tester missing replacement copy control'
  check_contains "$directory/regex-core.js" 'advanceStringIndex' 'regex tester missing zero-width match protection'
  check_contains "$directory/script.js" 'document.createElement' 'regex tester must render matches safely with DOM APIs'
  check_not_contains "$directory/script.js" 'innerHTML' 'regex tester must not inject user input as HTML'
  check_not_contains "$directory/regex-core.js" 'eval\(|new Function' 'regex tester must not execute user input'
}

check_text_diff() {
  local directory='tools/20260811_text-diff'
  check_tool_page "$directory"
  check_file "$directory/diff-core.js"
  check_contains "$directory/index.html" 'id="leftText"' 'text diff missing original text input'
  check_contains "$directory/index.html" 'id="rightText"' 'text diff missing comparison text input'
  check_contains "$directory/index.html" 'id="ignoreWhitespace"' 'text diff missing whitespace option'
  check_contains "$directory/index.html" 'id="ignoreCase"' 'text diff missing case option'
  check_contains "$directory/index.html" 'id="swapTexts"' 'text diff missing swap control'
  check_contains "$directory/index.html" 'id="copyDiff"' 'text diff missing copy control'
  check_contains "$directory/index.html" 'id="diffBody"' 'text diff missing result table'
  check_contains "$directory/diff-core.js" 'diffSequence' 'text diff missing line comparison algorithm'
  check_contains "$directory/script.js" 'document.createElement' 'text diff must render results safely with DOM APIs'
  check_not_contains "$directory/script.js" 'innerHTML' 'text diff must not inject text as HTML'
}

check_cron_expression_tool() {
  local directory='tools/20260811_cron-expression-tool'
  check_tool_page "$directory"
  check_file "$directory/cron-core.js"
  check_contains "$directory/index.html" 'id="cronExpression"' 'Cron tool missing expression input'
  check_contains "$directory/index.html" 'id="minuteField"' 'Cron tool missing minute field builder'
  check_contains "$directory/index.html" 'id="startTime"' 'Cron tool missing start-time input'
  check_contains "$directory/index.html" 'id="previewCount"' 'Cron tool missing preview-count selector'
  check_contains "$directory/index.html" 'id="scheduleList"' 'Cron tool missing future schedule list'
  check_contains "$directory/index.html" 'id="copyExpression"' 'Cron tool missing expression copy control'
  check_contains "$directory/index.html" 'id="copySchedule"' 'Cron tool missing schedule copy control'
  check_contains "$directory/cron-core.js" 'findNextOccurrences' 'Cron tool missing future occurrence calculation'
  check_contains "$directory/cron-core.js" 'matchesCron' 'Cron tool missing schedule matching logic'
  check_not_contains "$directory/script.js" 'innerHTML' 'Cron tool must render dynamic output safely'
}

check_token_inspector() {
  local directory='tools/20260811_token-inspector'
  check_tool_page "$directory"
  check_file "$directory/token-core.js"
  check_contains "$directory/index.html" 'id="tokenInput"' 'token inspector missing token input'
  check_contains "$directory/index.html" 'id="parseToken"' 'token inspector missing parse control'
  check_contains "$directory/index.html" 'id="keyInput"' 'token inspector missing verification/decryption key input'
  check_contains "$directory/index.html" 'id="verifyToken"' 'token inspector missing cryptographic validation control'
  check_contains "$directory/index.html" 'id="headerOutput"' 'token inspector missing header output'
  check_contains "$directory/index.html" 'id="payloadOutput"' 'token inspector missing payload output'
  check_contains "$directory/index.html" 'id="copyHeader"' 'token inspector missing header copy control'
  check_contains "$directory/index.html" 'id="copyPayload"' 'token inspector missing payload copy control'
  check_contains "$directory/token-core.js" 'crypto.subtle' 'token inspector must use Web Crypto for verification and decryption'
  check_not_contains "$directory/script.js" 'innerHTML' 'token inspector must not inject token content as HTML'
  check_not_contains "$directory/token-core.js" 'eval\(|new Function' 'token inspector must not execute token content'
}

check_timestamp_converter() {
  local directory='tools/20260810_timestamp-converter'
  check_tool_page "$directory"
  check_file "$directory/timestamp-core.js"
  check_contains "$directory/index.html" 'id="currentTimestamp"' 'timestamp converter missing live current timestamp'
  check_contains "$directory/index.html" 'id="timestampInput"' 'timestamp converter missing timestamp input'
  check_contains "$directory/index.html" 'id="timestampUnit"' 'timestamp converter missing timestamp unit selector'
  check_contains "$directory/index.html" 'id="timestampTimeZone"' 'timestamp converter missing timestamp time-zone selector'
  check_contains "$directory/index.html" 'id="dateTimeInput"' 'timestamp converter missing date-time input'
  check_contains "$directory/index.html" 'id="dateTimeTimeZone"' 'timestamp converter missing date-time time-zone selector'
  check_contains "$directory/index.html" 'id="copyDateResult"' 'timestamp converter missing date result copy control'
  check_contains "$directory/index.html" 'id="copyTimestampResult"' 'timestamp converter missing timestamp result copy control'
  check_contains "$directory/timestamp-core.js" 'Intl.DateTimeFormat' 'timestamp converter must use browser time-zone data'
  check_not_contains "$directory/script.js" 'innerHTML' 'timestamp converter must not inject dynamic HTML'
}

check_json_formatter() {
  local directory='tools/20260810_json-formatter'
  check_tool_page "$directory"
  check_file "$directory/json-core.js"
  check_contains "$directory/index.html" 'id="jsonInput"' 'JSON formatter missing input textarea'
  check_contains "$directory/index.html" 'id="repairToggle"' 'JSON formatter missing repair toggle'
  check_contains "$directory/index.html" 'id="expandAll"' 'JSON formatter missing expand-all control'
  check_contains "$directory/index.html" 'id="collapseAll"' 'JSON formatter missing collapse-all control'
  check_contains "$directory/index.html" 'id="copyFormatted"' 'JSON formatter missing copy control'
  check_contains "$directory/script.js" 'document.createElement' 'JSON formatter must render results safely with DOM APIs'
  check_contains "$directory/json-core.js" 'repairJson' 'JSON formatter missing repair pipeline'
  check_not_contains "$directory/json-core.js" 'eval\(|new Function' 'JSON formatter must not execute user input'
  check_not_contains "$directory/script.js" 'innerHTML' 'JSON formatter must not inject user input as HTML'
}


check_secret_key_generator() {
  local directory='tools/20260917_secret-key-generator'
  check_tool_page "$directory"
  check_file "$directory/secret-core.js"
  check_contains "$directory/index.html" 'value="base64" checked' 'secret key generator must default to Base64'
  check_contains "$directory/index.html" 'value="base64url"' 'secret key generator missing Base64URL option'
  check_contains "$directory/index.html" 'value="hex"' 'secret key generator missing hex option'
  check_contains "$directory/index.html" 'id="byteLength"' 'secret key generator missing byte length input'
  check_contains "$directory/index.html" 'value="32"' 'secret key generator must default to 32 bytes'
  check_contains "$directory/index.html" 'id="secretCount"' 'secret key generator missing count input'
  check_contains "$directory/secret-core.js" 'getRandomValues' 'secret key generator must use cryptographic randomness'
  check_contains "$directory/script.js" 'copyText' 'secret key generator missing copy behavior'
  check_contains "$directory/script.js" 'updatePresetState' 'secret key generator missing length preset selected state'
  check_contains "$directory/index.html" 'data-byte-preset="32" aria-pressed="true"' 'secret key generator must mark 32-byte preset as selected by default'
  check_contains "$directory/style.css" 'grid-template-rows: 20px 44px auto' 'secret key generator must align labels and inputs on shared rows'
}

check_bcrypt_tool() {
  local directory='tools/20260928_bcrypt-tool'
  check_tool_page "$directory"
  check_file "$directory/bcrypt-core.js"
  check_file "$directory/worker.js"
  check_file "$directory/vendor/bcryptjs-3.0.3.umd.js"
  check_file "$directory/vendor/LICENSE-bcryptjs-3.0.3.txt"
  check_file "$directory/vendor/README.md"
  check_contains "$directory/index.html" './vendor/bcryptjs-3.0.3.umd.js' 'Bcrypt tool must load local bcryptjs 3.0.3'
  check_contains "$directory/index.html" 'name="mode"' 'Bcrypt tool missing mode selector'
  check_contains "$directory/index.html" 'value="generate"' 'Bcrypt tool missing generate mode'
  check_contains "$directory/index.html" 'value="verify"' 'Bcrypt tool missing verify mode'
  check_contains "$directory/index.html" 'id="bcryptForm"' 'Bcrypt tool missing form'
  check_contains "$directory/index.html" 'id="passwordInput"' 'Bcrypt tool missing password input'
  check_contains "$directory/index.html" 'id="costInput"' 'Bcrypt tool missing cost input'
  check_contains "$directory/index.html" 'id="hashInput"' 'Bcrypt tool missing hash input'
  check_contains "$directory/index.html" 'id="runButton"' 'Bcrypt tool missing run control'
  check_contains "$directory/index.html" 'id="resultOutput"' 'Bcrypt tool missing result output'
  check_contains "$directory/index.html" 'id="copyResult"' 'Bcrypt tool missing copy control'
  check_contains "$directory/index.html" 'id="progressBar"' 'Bcrypt tool missing progress indicator'
  check_contains "$directory/bcrypt-core.js" 'utf8ByteLength' 'Bcrypt tool must check UTF-8 byte length'
  check_contains "$directory/bcrypt-core.js" '72' 'Bcrypt tool must enforce the Bcrypt 72-byte limit'
  check_contains "$directory/script.js" 'new Worker' 'Bcrypt tool must use a worker for hashing'
  check_contains "$directory/worker.js" 'bcrypt' 'Bcrypt worker missing local bcrypt implementation'
  check_not_contains "$directory/script.js" 'innerHTML' 'Bcrypt tool must not inject password or Hash content as HTML'
}

check_url_codec() {
  local directory='tools/20260928_url-codec'
  check_tool_page "$directory"
  check_file "$directory/url-core.js"
  check_contains "$directory/index.html" './url-core.js' 'URL codec must load its local conversion core'
  check_contains "$directory/index.html" './script.js' 'URL codec must load its local interaction script'
  check_contains "$directory/index.html" 'id="sourceInput"' 'URL codec missing source input'
  check_contains "$directory/index.html" 'id="resultOutput"' 'URL codec missing result output'
  check_contains "$directory/index.html" 'id="urlMode"' 'URL codec missing conversion mode selector'
  check_contains "$directory/index.html" 'id="encodeButton"' 'URL codec missing encode control'
  check_contains "$directory/index.html" 'id="decodeButton"' 'URL codec missing decode control'
  check_contains "$directory/index.html" 'id="clearButton"' 'URL codec missing clear control'
  check_contains "$directory/index.html" 'id="copyOutput"' 'URL codec missing copy control'
  check_contains "$directory/index.html" 'id="useAsInput"' 'URL codec missing use-as-input control'
  check_contains "$directory/index.html" 'id="conversionStatus"' 'URL codec missing conversion status'
  check_contains "$directory/url-core.js" 'encodeURIComponent' 'URL codec must use native encodeURIComponent'
  check_contains "$directory/url-core.js" 'decodeURIComponent' 'URL codec must use native decodeURIComponent'
  check_not_contains "$directory/script.js" 'innerHTML' 'URL codec must not inject URL content as HTML'
}

check_password_generator() {
  local directory='tools/20260810_random-password-generator'
  check_tool_page "$directory"
  check_file "$directory/password-core.js"
  check_contains "$directory/index.html" 'value="digits" checked' 'password generator must enable digits by default'
  check_contains "$directory/index.html" 'value="lowercase" checked' 'password generator must enable lowercase by default'
  check_contains "$directory/index.html" 'value="uppercase" checked' 'password generator must enable uppercase by default'
  check_contains "$directory/index.html" 'value="symbols"' 'password generator missing symbol option'
  check_contains "$directory/index.html" 'id="passwordCount"' 'password generator missing count input'
  check_contains "$directory/index.html" 'id="minLength"' 'password generator missing minimum length input'
  check_contains "$directory/index.html" 'id="maxLength"' 'password generator missing maximum length input'
  check_contains "$directory/index.html" 'id="includeCharacters"' 'password generator missing required characters input'
  check_contains "$directory/index.html" 'id="excludeCharacters"' 'password generator missing excluded characters input'
  check_contains "$directory/password-core.js" 'getRandomValues' 'password generator must use cryptographic randomness'
  check_contains "$directory/script.js" 'copyText' 'password generator missing copy behavior'
}

check_theme_contract() {
  check_contains 'assets/css/theme.css' '全站主题入口' 'theme.css must document the global theme entry point'
  check_contains 'assets/css/theme.css' '--ink-soft:' 'theme.css missing semantic text color tokens'
  check_contains 'assets/css/theme.css' '--control-bg:' 'theme.css missing semantic surface tokens'
  check_contains 'assets/css/theme.css' '--control-line:' 'theme.css missing accessible control boundary tokens'
  check_contains 'assets/css/theme.css' 'opacity: 1;' 'theme.css must normalize placeholder opacity'
  check_contains 'assets/css/theme.css' '--shadow-card-hover:' 'theme.css missing semantic shadow tokens'
  check_contains 'assets/css/theme.css' '--radius-section:' 'theme.css missing semantic radius tokens'
  check_contains 'assets/css/theme.css' '.info-card {' 'theme.css missing shared info card component'
  check_contains 'assets/css/theme.css' '.form-message,' 'theme.css missing shared form message component'
  check_contains 'assets/css/theme.css' ':root[data-theme="jade"]' 'theme.css missing jade theme'
  check_contains 'assets/css/theme.css' ':root[data-theme="blueprint"]' 'theme.css missing blueprint theme'
  check_contains 'assets/css/theme.css' ':root[data-theme="soda"]' 'theme.css missing soda theme'
  check_contains 'assets/css/theme.css' ':root[data-theme="violet"]' 'theme.css missing violet theme'
  check_contains 'assets/css/theme.css' ':root[data-theme="night"]' 'theme.css missing night theme'
  check_contains 'assets/js/common.js' "DEFAULT_THEME = 'cloud'" 'common.js missing default cloud theme'
  check_contains 'assets/js/common.js' "THEME_STORAGE_KEY = 'toolbox-theme'" 'common.js missing theme persistence key'
  check_contains 'assets/js/common.js' 'document.documentElement.dataset.theme' 'common.js must apply theme on the document root'
  check_contains 'assets/js/common.js' 'window.localStorage.setItem' 'common.js must persist the selected theme'

  local css_file
  while IFS= read -r css_file; do
    if rg -q '#[0-9a-fA-F]{3,8}|rgba?\(' "$css_file"; then
      fail "$css_file must use theme color and shadow variables"
    fi
    if rg -q 'border-radius:[[:space:]]*[0-9]' "$css_file"; then
      fail "$css_file must use theme radius variables"
    fi
    if rg -q 'font-family:[[:space:]]*(ui-monospace|SFMono|"SFMono|Consolas|Georgia)' "$css_file"; then
      fail "$css_file must use theme font variables"
    fi
  done < <(rg --files tools -g 'style.css')
}

check_hash_generator() {
  local directory='tools/20260810_hash-generator'
  check_tool_page "$directory"
  check_file "$directory/hash-core.js"
  check_contains "$directory/index.html" 'multiple' 'hash generator file input must accept multiple files'
  check_contains "$directory/index.html" 'MD5' 'hash generator missing MD5 option'
  check_contains "$directory/index.html" 'SHA-1' 'hash generator missing SHA-1 option'
  check_contains "$directory/index.html" 'SHA-256' 'hash generator missing SHA-256 option'
  check_contains "$directory/index.html" 'SHA-384' 'hash generator missing SHA-384 option'
  check_contains "$directory/index.html" 'SHA-512' 'hash generator missing SHA-512 option'
  check_contains "$directory/index.html" 'JAVA-HASHCODE' 'hash generator missing Java String.hashCode option'
  check_contains "$directory/index.html" 'id="outputEncoding"' 'hash generator missing output encoding control'
  check_contains "$directory/index.html" 'value="hex" selected' 'hash generator must default to Hex output'
  check_contains "$directory/index.html" 'value="base64"' 'hash generator missing Base64 output'
  check_contains "$directory/index.html" 'value="base64url"' 'hash generator missing Base64URL output'
  check_contains "$directory/index.html" 'value="MD5" checked' 'hash generator must select MD5 by default'
  check_contains "$directory/index.html" 'value="SHA-256" checked' 'hash generator must select SHA-256 by default'
  check_not_contains "$directory/index.html" 'value="SHA-1" checked' 'hash generator must not select SHA-1 by default'
  check_contains "$directory/hash-core.js" 'md5Hex' 'hash generator missing local MD5 implementation'
  check_contains "$directory/hash-core.js" 'javaStringHashCode' 'hash generator missing Java String.hashCode implementation'
  check_contains "$directory/script.js" 'crypto.subtle' 'hash generator missing Web Crypto hashing'
  check_contains "$directory/script.js" 'file.arrayBuffer' 'hash generator missing local file reading'
}

check_timezone_clock() {
  local directory='tools/20260810_multi-timezone-clock'
  check_tool_page "$directory"
  check_contains "$directory/script.js" "Asia/Shanghai" 'timezone clock missing China default'
  check_contains "$directory/script.js" "Asia/Singapore" 'timezone clock missing Singapore default'
  check_contains "$directory/script.js" "America/New_York" 'timezone clock missing USA default'
  check_contains "$directory/script.js" "Europe/Berlin" 'timezone clock missing Germany default'
  check_contains "$directory/script.js" "Asia/Ho_Chi_Minh" 'timezone clock missing Vietnam default'
  check_contains "$directory/script.js" 'scheduleSecondTick' 'timezone clock missing second-boundary scheduling'
  check_contains "$directory/script.js" 'scheduleMinuteSync' 'timezone clock missing minute synchronization'
  check_contains "$directory/script.js" 'removeClock' 'timezone clock missing delete behavior'
  check_contains "$directory/index.html" 'role="combobox"' 'timezone input must expose a searchable combobox'
  check_contains "$directory/index.html" 'role="listbox"' 'timezone dropdown must expose a listbox'
  check_contains "$directory/script.js" 'filterTimeZoneOptions' 'timezone dropdown missing filter behavior'
  check_contains "$directory/script.js" 'getTimeZoneLabel' 'timezone clock missing canonical Chinese label lookup'
  check_contains "$directory/script.js" 'canonicalZoneLabels' 'timezone clock missing IANA alias label support'
  check_contains "$directory/script.js" 'beginClockDrag' 'timezone clocks missing pointer drag behavior'
  check_contains "$directory/script.js" 'syncClockOrderFromDom' 'timezone clocks missing order synchronization'
  check_contains "$directory/script.js" "className = 'drag-handle'" 'timezone clocks missing drag handles'
  check_contains "$directory/script.js" 'drag-preview' 'timezone clocks missing pointer-following drag preview'
  check_contains "$directory/script.js" 'animateClockReflow' 'timezone clocks missing reorder animation'
  check_contains "$directory/index.html" 'role="switch"' 'timezone clock missing hide-seconds switch'
  check_contains "$directory/script.js" 'STORAGE_KEY' 'timezone clock missing local storage key'
  check_contains "$directory/script.js" 'loadState' 'timezone clock missing local storage restore'
  check_contains "$directory/script.js" 'saveState' 'timezone clock missing local storage persistence'
  check_contains "$directory/script.js" 'hideSeconds' 'timezone clock missing hide-seconds behavior'
  check_contains "$directory/script.js" "南非（约翰内斯堡）" 'timezone list missing major African countries'
  check_contains "$directory/script.js" "墨西哥（墨西哥城）" 'timezone list missing major North American countries'
  check_contains "$directory/script.js" "巴西（圣保罗）" 'timezone list missing major South American countries'
  check_contains "$directory/script.js" "澳大利亚（悉尼）" 'timezone list missing major Oceanian countries'
  check_contains "$directory/script.js" "印度（加尔各答）" 'timezone list missing major Asian countries'
}

check_calculator_rsa() {
  check_tool_page 'tools/20260807_multiline-calculator'
  check_tool_page 'tools/20260311_rsa-encrypt'
  check_contains 'tools/20260807_multiline-calculator/script.js' 'const evaluate' 'calculator parser must be preserved'
  check_file 'tools/20260311_rsa-encrypt/vendor/jsencrypt-3.3.2.min.js'
  check_file 'tools/20260311_rsa-encrypt/vendor/LICENSE-jsencrypt-3.3.2.txt'
  check_file 'tools/20260311_rsa-encrypt/vendor/README.md'
  check_contains 'tools/20260311_rsa-encrypt/index.html' './vendor/jsencrypt-3.3.2.min.js' 'RSA page must load local JSEncrypt 3.3.2'
  check_contains 'tools/20260311_rsa-encrypt/script.js' 'formatPublicKey' 'RSA key formatting must be preserved'
  check_absent 'multiline-calculator.html'
  check_absent 'RSA_encrypt.html'
}

check_tax_word() {
  check_tool_page 'tools/20250127_annual-bonus-tax'
  check_tool_page 'tools/20251222_word-filter'
  check_contains 'tools/20250127_annual-bonus-tax/script.js' 'calculatePostTax' 'annual bonus post-tax calculation must be preserved'
  check_contains 'tools/20250127_annual-bonus-tax/script.js' 'calculatePreTax' 'annual bonus pre-tax calculation must be preserved'
  check_contains 'tools/20251222_word-filter/script.js' 'getBaseForm' 'word morphology recognition must be preserved'
  check_absent '年终奖计税.html'
  check_absent '智能单词筛选器.html'
}

case "$group" in
  home)
    check_home
    ;;
  calculator-rsa)
    check_calculator_rsa
    ;;
  tax-word)
    check_tax_word
    ;;
  timezone)
    check_timezone_clock
    ;;
  hash)
    check_hash_generator
    ;;
  password)
    check_password_generator
    ;;
  secret-key)
    check_secret_key_generator
    ;;
  bcrypt)
    check_bcrypt_tool
    ;;
  url-codec)
    check_url_codec
    ;;
  json)
    check_json_formatter
    ;;
  timestamp)
    check_timestamp_converter
    ;;
  token)
    check_token_inspector
    ;;
  image)
    check_image_converter
    ;;
  mp3)
    check_mp3_compressor
    ;;
  encoding)
    check_encoding_converter
    ;;
  json-yaml)
    check_json_yaml_converter
    ;;
  qr)
    check_qr_code_tool
    ;;
  ipv4)
    check_ipv4_subnet_calculator
    ;;
  ip-info)
    check_ip_info_lookup
    ;;
  sql)
    check_sql_formatter
    ;;
  text-list)
    check_text_list_organizer
    ;;
  identifier)
    check_identifier_generator
    ;;
  regex)
    check_regex_tester
    ;;
  text-diff)
    check_text_diff
    ;;
  cron)
    check_cron_expression_tool
    ;;
  theme)
    check_home
    check_theme_contract
    ;;
  all)
    check_home
    check_calculator_rsa
    check_tax_word
    check_timezone_clock
    check_hash_generator
    check_password_generator
    check_secret_key_generator
    check_bcrypt_tool
    check_url_codec
    check_json_formatter
    check_timestamp_converter
    check_token_inspector
    check_image_converter
    check_mp3_compressor
    check_encoding_converter
    check_json_yaml_converter
    check_qr_code_tool
    check_ipv4_subnet_calculator
    check_ip_info_lookup
    check_sql_formatter
    check_text_list_organizer
    check_identifier_generator
    check_regex_tester
    check_text_diff
    check_cron_expression_tool
    check_theme_contract
    ;;
  *)
    printf 'Unknown group: %s\n' "$group" >&2
    exit 2
    ;;
esac

if (( failures > 0 )); then
  printf '%s check(s) failed\n' "$failures"
  exit 1
fi

printf 'PASS: %s structure checks\n' "$group"
