from .db import session_scope


def get_session():
    with session_scope() as session:
        yield session
