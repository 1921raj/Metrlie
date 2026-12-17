#!/bin/sh
set -eu

HTML_FILE="/usr/share/nginx/html/index.html"
API_BASE="${VITE_API_BASE_URL:-}"

if [ -n "$API_BASE" ] && [ -f "$HTML_FILE" ]; then
  # Strip trailing slash and escape HTML/sed special chars before injecting into meta tag.
  CLEAN_URL=$(printf '%s' "$API_BASE" | sed -e 's:/*$::' -e 's/&/\&amp;/g' -e 's/"/\&quot;/g' -e 's/</\&lt;/g' -e 's/>/\&gt;/g')
  ESCAPED_SED=$(printf '%s' "$CLEAN_URL" | sed -e 's/[\/&|]/\\&/g')
  sed -i "s|<meta name=\"tokencut-api-base\" content=\"[^\"]*\" />|<meta name=\"tokencut-api-base\" content=\"${ESCAPED_SED}\" />|g" "$HTML_FILE"
fi
