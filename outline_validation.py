"""Validate hierarchical course deck groups and per-deck framework outlines."""


def validate_outline_file(outline, decks, course_label):
    assert isinstance(outline, dict), f'{course_label}: outline.json must be an object'
    deck_pages = {d['id']: d['pages'] for d in decks}
    deck_ids = list(deck_pages)

    groups = outline.get('deckGroups')
    assert isinstance(groups, list) and groups, f'{course_label}: missing deckGroups'
    grouped_ids = []
    for idx, g in enumerate(groups):
        assert isinstance(g.get('title'), str) and g['title'].strip(), f'{course_label}: empty group title #{idx}'
        assert isinstance(g.get('decks'), list) and g['decks'], f'{course_label}: empty group decks #{idx}'
        grouped_ids.extend(g['decks'])
    assert grouped_ids == deck_ids, f'{course_label}: deckGroups must list every deck exactly once in order'

    outlines = outline.get('outlines')
    assert isinstance(outlines, dict), f'{course_label}: missing outlines map'
    assert set(outlines) == set(deck_ids), f'{course_label}: outlines keys mismatch decks'

    for did, total in deck_pages.items():
        sections = outlines[did]
        assert isinstance(sections, list) and sections, f'{course_label}/{did}: empty outline'
        _validate_range(sections, 1, total, depth=0, label=f'{course_label}/{did}')


def _validate_range(nodes, start, end, depth, label):
    assert depth <= 1, f'{label}: outline nesting too deep (max 2 levels)'
    cursor = start
    for i, node in enumerate(nodes):
        title = node.get('title')
        assert isinstance(title, str) and title.strip(), f'{label}[{i}]: empty title'
        s, e = node.get('start'), node.get('end')
        assert type(s) is int and type(e) is int, f'{label}[{i}]: start/end must be int'
        assert s == cursor, f'{label}[{i}] ({title}): start {s} != expected {cursor}'
        assert s <= e <= end, f'{label}[{i}] ({title}): invalid range {s}..{e} within {start}..{end}'
        children = node.get('children')
        if children is not None:
            assert isinstance(children, list) and len(children) >= 2, f'{label}[{i}] ({title}): children must have >=2 items'
            _validate_range(children, s, e, depth + 1, f'{label}[{i}]')
        cursor = e + 1
    assert cursor - 1 == end, f'{label}: outline ends at {cursor - 1}, expected {end}'
