// A local phrase reader. Callers show the proposed fields before applying them.
(() => {
  'use strict';
  const small = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
  const tens = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
  const tensPattern = new RegExp('\\b(' + tens.join('|') + ')(?:[ -]+(' + small.slice(1,10).join('|') + '))?\\b', 'g');
  const numberPattern = new RegExp('\\b(' + small.join('|') + ')\\b', 'g');
  const n = '(\\d+(?:\\.\\d+)?)';
  const dimension = n + '(?: ft)? by ' + n + '(?: ft)?';
  const material = 'pickleglass|chain link|glass';
  const height = n + ' ft(?: tall| high)?';
  const products = 'perimeter|dividers|lights|canopy|door';
  const phraseStart = '(?:(?:a|an|the) )?(?:\\d+ )?(?:' + height + ' (?:wide )?)?' +
    '(?:(?:' + material + '|standalone|integrated|glass integrated) )?(?:' + products + ')\\b';
  const nextProduct = new RegExp('\\b(' + products + ') (?=' + phraseStart + ')', 'g');
  const nextVerb = new RegExp('\\b(' + products + '|courts?) (?=(?:add|put|place|install|make|use|include)\\b)', 'g');
  const productNames = new RegExp('\\b(' + products + ')\\b','g');
  const negatives = /\b(?:no|not|never|except|without|remove|exclude|skip|omit|avoid|instead|do n't|don't|dont|cancel|existing|demolish|or|neither|nor|none)\b/;
  function normalize(text) {
    return String(text ?? '').toLowerCase()
      .replace(/[’′]/g, "'").replace(/[”″]/g, '"').replace(/[‐‑–—]/g, '-')
      .replace(tensPattern, (_,t,u) => String((tens.indexOf(t)+2)*10 + (u ? small.indexOf(u) : 0)))
      .replace(numberPattern, word => String(small.indexOf(word)))
      .replace(/\b([1-9]) hundred(?: (?:and )?(\d{1,2})\b)?/g,(_,h,r)=> String(+h*100 + +(r||0)))
      .replace(/(\d+) point (\d+)/g, '$1.$2')
      .replace(/(\d+)'\s*(\d{1,2})"/g, (_,f,i) => (+f + +i/12) + ' ft')
      .replace(/(\d)'/g, '$1 ft ').replace(/(\d)\s*-?\s*(?:feet|foot|ft)\b/gu, '$1 ft')
      .replace(/\bft\.(?=\s+(?:by|tall|high|wide|glass|pickle|chain|around|dividers?|perimeter|canopy|door|gate|aisle|from))/g, 'ft')
      .replace(/(\d|ft)\s*[×x]\s*(?=\d)/g, '$1 by ')
      .replace(/([a-z])-([a-z])/g, '$1 $2').replace(/(\d)-(court|row|light|door)/g,'$1 $2')
      .replace(/\bpickle\s*glass\b/g, 'pickleglass').replace(/\bchain\s*link\b/g,'chain link')
      .replace(/\bpickle\s*ball\b/g,'pickleball').replace(/\bpaddle courts?\b/g,'padel courts')
      .replace(/\b(?:walkway|aisleway|aisle|corridor)\b/g,'aisle')
      .replace(/\b(?:light poles?|lighting poles?|pole lights?|lights?)\b/g,'lights')
      .replace(/\b(?:all the way around|all around|around|on) (?:the )?(?:outside|exterior|perimeter)\b/g,'perimeter')
      .replace(/\b(?:all the way around|all around)(?: (?:the )?(?:courts?|them))?\b/g,'perimeter')
      .replace(/\b(?:in )?between (?:the |each |all )?(?:courts?|them)\b/g, (match,index,source) =>
        /\b(?:aisle|lights|dividers|door|gate)$/.test(source.slice(0,index).trim()) ? '' : 'dividers')
      .replace(/\b(?:fence|fencing) around (?:the )?perimeter\b/g,'perimeter')
      .replace(/\b(?:separators?|dividing fences?|divider fences?|dividers?)\b/g,'dividers')
      .replace(/\b(?:outer fence|outside fence|perimeter fencing|perimeter fence|perimeter)\b/g,'perimeter')
      .replace(/\b(?:free standing|freestanding|stand alone)\b/g,'standalone')
      .replace(/\b(?:gate|door)\b/g,'door')
      .replace(/[ \t]+/g,' ').trim();
  }

  // Split an unpunctuated sequence only where a new product or action starts.
  // A negative direction stays together so its latter half cannot become an addition.
  function speechParts(text) {
    const source = normalize(text)
      .replace(/\bwidths?\s*:?\s*(?:of |are )?\d+(?:\.\d+)?(?: ft)?(?:\s*,\s*\d+(?:\.\d+)?(?: ft)?)+/g,
        list => list.replace(/\s*,\s*/g,'|'));
    const phrases=[];
    for (let sentence of source.split(/\n|[;!?]|\.(?!\d)|\b(?:but|then)\b|,(?=\s*(?:add|put|include|install|use|make)\b)/)) {
      const negative = sentence.match(negatives);
      if (negative) {
        const before=sentence.slice(0,negative.index).replace(/\b(?:and|with|plus|do)\s*$/,'');
        if (negative[0]==='or' || !/\b(?:courts?|rows?|dividers|perimeter|lights|canopy|door)\b/.test(before)) {
          phrases.push(sentence);
          continue;
        }
        phrases.push(sentence.slice(negative.index));
        sentence=before;
      }
      const pieces=sentence.replace(nextVerb,'$1,').replace(nextProduct,'$1,')
        .split(/,|\b(?:and|with|plus)\b/).map(x=>x.trim()).filter(Boolean);
      // "Glass and chain link perimeter" is ambiguous. Keep both options
      // together, unless a second named fence role makes the scopes distinct.
      const mat = new RegExp('\\b(?:' + material + ')\\b');
      for (let i=1; i<pieces.length; i++) {
        const a=pieces[i-1], b=pieces[i];
        if (mat.test(a) && mat.test(b) && !/\b(?:canopy|lights|door)\b/.test(a+' '+b)
            && [a,b].filter(x=>/\b(?:perimeter|dividers)\b/.test(x)).length===1) {
          pieces[i] = a + ' ' + b;
          pieces[i-1]='';
        }
      }
      phrases.push(...pieces);
    }
    return phrases;
  }

  function parseBrief(text) {
    const result = { warnings: [] }, conflicts = new Set(), groups = [], sizes = [];
    const warn = msg => { if (!result.warnings.includes(msg)) result.warnings.push(msg); };
    function conflict(key) {
      delete result[key];
      conflicts.add(key);
      warn('Multiple values for ' + key + '. Choose the setting manually.');
    }
    function put(key, value) {
      if (conflicts.has(key)) return;
      if ((typeof value === 'number' && (!Number.isFinite(value) || value <= 0)) ||
          (Array.isArray(value) && value.some(v=>!Number.isFinite(v)||v<=0))) {
        warn('Check the value for ' + key + '.');
        return;
      }
      if (key in result && JSON.stringify(result[key]) !== JSON.stringify(value)) {
        conflict(key);
      } else result[key] = value;
    }
    function describe(kind, bit) {
      const obj = {};
      if (kind === 'door') {
        const origin = bit.match(new RegExp(n + ' ft (?:in )?from (?:the )?(left|right)\\b'));
        if (origin) {
          obj.offset = +origin[1];
          obj.from = origin[2];
          bit = bit.replace(origin[0], '');
        }
        const width = bit.match(new RegExp(height + '(?: wide)?'));
        if (width && !/high|tall/.test(width[0])) obj.width = +width[1];
        const edge = bit.match(/\b(top|bottom)\b/);
        if (edge) obj.side = edge[1];
      } else {
        const tall = bit.match(new RegExp('\\b' + height + '\\b'));
        if (tall) obj.height = +tall[1];
        if (kind === 'lights') {
          const quantity = bit.match(/\b(\d+) (?:\d+(?:\.\d+)? ft (?:tall |high )?)?lights\b|\blights (\d+)\b(?! ft)/);
          if (quantity) obj.count = +(quantity[1] || quantity[2]);
        } else if (kind === 'canopy') {
          if (/\bstandalone\b/.test(bit)) obj.support = 'Standalone';
          else if (/\b(?:glass integrated|integrated|attached to (?:the )?(?:pickle)?glass)\b/.test(bit)) obj.support = 'Glass integrated';
        } else {
          const mats = new Set([...bit.matchAll(new RegExp('\\b(' + material + ')\\b','g'))]
            .map(m => m[1] === 'chain link' ? 'Chain link' : 'PickleGlass'));
          const heights = new Set([...bit.matchAll(new RegExp('\\b' + height + '\\b','g'))].map(m=>+m[1]));
          if (mats.size>1 || heights.size>1) return conflict(kind);
          if (mats.size) obj.material = [...mats][0];
        }
      }
      if (Object.values(obj).some(v => typeof v === 'number' && (!Number.isFinite(v) || v <= 0))) {
        warn('Check the ' + kind + ' values.');
        return;
      }
      put(kind,obj);
      const unhandled = [...bit.matchAll(/\d+(?:\.\d+)?/g)].map(m=>+m[0]);
      for(const value of Object.values(obj)) {
        const i=unhandled.indexOf(value);
        if(i>=0) unhandled.splice(i,1);
      }
      if (unhandled.length) warn('Check additional numbers for ' + kind + '.');
    }
    for (let clause of speechParts(text)) {
      clause = clause.trim().replace(/\s+/g,' ');
      if (!clause) continue;
      if (negatives.test(clause) || /[-−]\s*\d|\d\s*(?:m|meters?|metres?|inches?|in)\b(?! (?:a |each |the )?rows?)|"/.test(clause)) {
        if (negatives.test(clause)) {
          for (const [key] of clause.matchAll(productNames)) {
            delete result[key];
            conflicts.add(key);
          }
        }
        warn('Review manually · ' + clause);
        continue;
      }
      let bit = ' ' + clause + ' ';
      // Product footprints and other object dimensions cannot define a court cell.
      if (/\b(?:canopy|door|lights|aisle|patio|parking|clubhouse|bench|building|slab|pad|site|lot|deck|roof)\b/.test(bit) &&
          /\b(?:\d by \d|widths?|depth)\b/.test(bit.replace(/\d+(?:\.\d+)?(?: ft)?/g,'1'))) {
        warn('Review footprint manually · ' + clause);
        continue;
      }
      if (/\b\d+ by \d+ (?:pickleball |tennis |padel )?courts?\b/.test(bit)) {
        warn('Specify court counts as rows of columns and dimensions separately.');
        continue;
      }
      const find = (pattern,handle) => {
        bit = bit.replace(pattern, (...args) => { handle(...args); return ' '; }).replace(/\s+/g,' ');
      };
      find(/\b(\d+) rows? (?:of |by )?(\d+)\b/g, (_,r,c) => {put('rows',+r); put('cols',+c)});
      find(/\b(\d+) (?:rows?|banks?)\b/g, (_,r) => put('rows',+r));
      find(/\b(\d+) (?:columns?|across|per row|courts? per row)\b/g, (_,c) => put('cols',+c));
      find(/\b(\d+) (pickleball |tennis |padel )?courts?\b/g,(_,c,s) => {
        put('count',+c);
        if(s) put('sport',s[0].toUpperCase()+s.trim().slice(1));
      });
      find(/\b(pickleball|tennis|padel)\b/g,(_,s)=>put('sport',s[0].toUpperCase()+s.slice(1)));
      find(/\bwidths?\s*:?\s*(?:of |are )?(\d+(?:\.\d+)?(?: ft)?(?:\|\d+(?:\.\d+)?(?: ft)?)*)/g,
        (_,s) => put('widths',s.split('|').map(parseFloat)));
      find(/\bdepth\s*:?\s*(?:of |is )?(\d+(?:\.\d+)?)(?: ft)?\b/g,(_,d)=>put('depth',+d));
      find(/\b(\d+(?:\.\d+)?) ft (?:wide )?aisle\b|\baisle (?:of )?(\d+(?:\.\d+)?) ft\b/g,(_,a,b)=>put('aisle',+(a||b)));
      find(new RegExp('\\b(\\d+) (?:(?:at|measuring) )?' + dimension + '\\b','g'),(_,qty,w,d)=>groups.push([+qty,+w,+d]));
      find(new RegExp('\\b' + dimension + '\\b','g'),(_,w,d)=>sizes.push([+w,+d,clause]));
      bit = bit.trim();
      const objects = [...bit.matchAll(productNames)];
      if (objects.length === 1) {
        describe(objects[0][1], bit);
        if (/\b(?:bench|benches|trees?|landscaping|shade|parking|netting|walls?|steps?|drains?)\b/.test(bit))
          warn('Review extra details · ' + clause);
      } else if (objects.length > 1 || /\d/.test(bit) || bit && !/^(?:in|first|rest|remaining|each|the|courts?|court in each row|of|add|build|put|please|make|give|me|a|an|new|:|is|are|at|all| )+$/.test(bit)) {
        warn('Review manually · ' + clause);
      }
    }

    if (result.rows && result.cols) put('count', result.rows * result.cols);
    if (result.count && result.rows && Number.isInteger(result.count/result.rows)) put('cols',result.count/result.rows);
    if (result.count && result.cols && Number.isInteger(result.count/result.cols)) put('rows',result.count/result.cols);
    if (result.rows && result.count && result.count % result.rows) warn('Court count does not divide evenly into rows.');
    if (groups.length) {
      const total=groups.reduce((s,[count])=>s+count,0);
      put('count',total);
      // An even repetition of each size produces one possible row pattern.
      // Require a shared depth and always surface the ordering assumption.
      const gcd=(a,b)=>b ? gcd(b,a%b) : a;
      const rows=result.rows || (result.cols ? total/result.cols : groups.map(g=>g[0]).reduce(gcd));
      const cols=total/rows;
      if (groups.length>1 && result.count===total && Number.isInteger(rows) && Number.isInteger(cols) &&
          rows>0 && rows<=30 && cols>0 && cols<=30 && (rows>1 || result.rows || result.cols) &&
          (!result.cols || result.cols===cols) && !conflicts.has('rows') && !conflicts.has('cols') &&
          groups.every(([count,,depth])=>count>0 && count%rows===0 && depth===groups[0][2])) {
        put('rows',rows);put('cols',cols);
        put('widths',groups.flatMap(([count,width])=>Array(count/rows).fill(width)));
        put('depth',groups[0][2]);
        warn('Assumed '+rows+' rows of '+cols+', with sizes in the order given from left to right. Confirm the arrangement.');
      } else if (groups.length===1) {
        put('widths',[groups[0][1]]);put('depth',groups[0][2]);
      } else warn('Choose how to arrange the different court sizes manually.');
    }
    if (sizes.length===1) {
      put('widths',[sizes[0][0]]);put('depth',sizes[0][1]);
    } else if (sizes.length===2 && /first/.test(sizes[0][2]) && /rest|remaining|others/.test(sizes[1][2]) &&
        sizes[0][1]===sizes[1][1] && result.cols>1 && result.cols<=30) {
      put('widths',[sizes[0][0], ...Array(result.cols-1).fill(sizes[1][0])]);
      put('depth',sizes[0][1]);
    } else if (sizes.length) warn('Enter the different court sizes manually.');
    if (result.widths?.length>1 && result.cols && result.widths.length!==result.cols)
      warn('The number of widths does not match the columns.');
    if (!Object.keys(result).some(k=>k!=='warnings') && !result.warnings.length) warn('Describe the court layout or materials to get started.');
    return result;
  }
  globalThis.parseBrief=parseBrief;
})();
