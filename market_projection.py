"""Audit-bound public square projection. No observation data or decisions change."""
from collections import defaultdict
import hashlib
import html
import json
from pathlib import Path

from failure_codes import FAILURE_COLOURS


def load_taxonomy(path):
    source=Path(path).read_text()
    result={}
    for name in ('funds','companySectors','overviewGroups'):
        marker='const '+name+' = '
        start=source.index(marker)+len(marker)
        result[name],_=json.JSONDecoder().raw_decode(source[start:])
    return result


def group_for(category,label,taxonomy):
    groups=taxonomy['overviewGroups']
    if category!='stocks':return category if category in groups else 'unclassified'
    symbol=label.split(' · ')[0].strip()
    if symbol in taxonomy['funds']:return taxonomy['funds'][symbol]['market']
    return 'equities' if symbol in taxonomy['companySectors'] else 'unclassified'


def project(index,taxonomy):
    groups=defaultdict(list)
    for source in index['types']:
        for record in source['series']:
            group=group_for(source['id'],record['label'],taxonomy)
            groups[group].append(dict(record,source_type=source['id']))
    return groups


def grid(records,group,state):
    tiles=[]
    for row in records:
        mask=row['mask'];classes='square confirmed-square' if not mask else 'square failed-square'
        style=''
        if mask:
            colours=[colour for bit,(_,colour) in FAILURE_COLOURS.items() if mask & bit]
            bands=[f'{colour} {i/len(colours)*100}% {(i+1)/len(colours)*100}%' for i,colour in enumerate(colours)]
            background=colours[0] if len(colours)==1 else 'linear-gradient(90deg,'+','.join(bands)+')'
            style=' style="background:'+background+'"'
        label=html.escape(row['label']+' · '+row['variable'],quote=True)
        tiles.append(f'<span class="{classes}" data-series-id="{row["id"]}" data-source-type="{row["source_type"]}" data-failure-mask="{mask}" title="{label}"{style}></span>')
    if not tiles:return ''
    return f'<div class="series-grid" data-series-market="{group}" data-series-state="{state}" role="group" aria-label="{len(records):,} {state} squares shown">'+''.join(tiles)+'</div>'


def render(data,directory):
    """Use exact matching names when present; old publishers can defer to JS."""
    if data.get('schema')!=4:return None
    directory=Path(directory);path=directory/'series-names.json';classifier=directory/'market-taxonomy.js'
    if not path.exists() or not classifier.exists():return None
    if path.stat().st_size>32*1024**2 or classifier.stat().st_size>256*1024:return None
    index=json.loads(path.read_text())
    digest=hashlib.sha256(json.dumps(data,sort_keys=True,separators=(',',':'),ensure_ascii=False,allow_nan=False).encode()).hexdigest()
    if index.get('counts_sha256')!=digest:return None
    from series_names import validate_names
    validate_names(index,data)
    taxonomy=load_taxonomy(classifier);groups=project(index,taxonomy);blocks=[]
    for group,label in taxonomy['overviewGroups'].items():
        records=groups[group]
        if not records:continue
        passed=[r for r in records if r['mask']==0];failed=[r for r in records if r['mask']!=0]
        heading=html.escape(label)+f' · {len(passed):,} eligible shown · {len(failed):,} excluded shown'
        blocks.append(f'<section data-market-group="{group}"><h3>{heading}</h3>'+grid(passed,group,'eligible')+grid(failed,group,'excluded')+'</section>')
    return ''.join(blocks)
