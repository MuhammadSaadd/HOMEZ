import React from 'react';
(globalThis as unknown as { React: typeof React }).React = React;
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
const { default: IvoriCredit, IVORI_URL } = require('../src/components/layout/IvoriCredit');

const html = renderToStaticMarkup(createElement(IvoriCredit));
assert.equal(IVORI_URL, 'https://www.ivoridigitals.com/');
assert.match(html, /Powered by/);
assert.match(html, /<a [^>]*href="https:\/\/www\.ivoridigitals\.com\/"/);
assert.match(html, /rel="noopener noreferrer"/);
assert.match(html, />Ivori Digitals<\/a>/);
console.log('footer attribution ok');
