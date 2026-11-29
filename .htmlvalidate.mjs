// SPDX-FileCopyrightText: 2026 clemgrass
// SPDX-License-Identifier: Apache-2.0

// Valida el HTML de dist/, el que llega al navegador (ADR 0011).
export default {
  root: true,
  extends: ['html-validate:recommended'],
  rules: {
    // `<ul role="list">` no es redundante en la mesa: Safari le quita la
    // semántica de lista a un <ul> con `list-style: none` o `display: grid`.
    'no-redundant-role': ['error', { exclude: ['list'] }],
  },
};
