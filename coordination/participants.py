"""Current public participants and complete supported historical rosters."""
PEOPLE = {name.lower(): name for name in
          ('Juan', 'Emily', 'Brian', 'Amir', 'Seann', 'Taha', 'Saswato', 'TH', 'Jion', 'Vitoria', 'Olga', 'Linh')}
LEGACY_PEOPLE = frozenset(tuple(PEOPLE)[:9])
ELEVEN_PEOPLE = frozenset(tuple(PEOPLE)[:11])
PUBLIC_ROSTERS = (LEGACY_PEOPLE, ELEVEN_PEOPLE, frozenset(PEOPLE))
