from typing import Iterable

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.security import decode_access_token
from app.db.database import get_db
from app.db.models import User

bearer_scheme = HTTPBearer(auto_error=False)

ROLE_LABELS = {
    "admin": "Administrador",
    "tecnico": "Técnico ambiental",
    "analista": "Analista ambiental",
    "consulta": "Usuario de consulta",
}

ROLE_PERMISSIONS = {
    "admin": [
        "users:manage",
        "thresholds:manage",
        "stations:manage",
        "geography:manage",
        "dem:manage",
        "measurements:write",
        "meteorology:write",
        "maps:generate",
        "analysis:run",
        "reports:generate",
    ],
    "tecnico": [
        "geography:manage",
        "dem:manage",
        "measurements:write",
        "meteorology:write",
        "maps:view",
        "reports:generate",
    ],
    "analista": [
        "geography:view",
        "dem:view",
        "stations:view",
        "maps:generate",
        "analysis:run",
        "reports:generate",
    ],
    "consulta": [
        "geography:view",
        "dem:view",
        "stations:view",
        "maps:view",
        "reports:view",
    ],
}


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Autenticación requerida. Inicia sesión para continuar.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    payload = decode_access_token(credentials.credentials)
    if not payload or "sub" not in payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token inválido o expirado.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    user_id = int(payload["sub"])
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Usuario no encontrado.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Tu cuenta está desactivada. Contacta al administrador.",
        )
    return user


def require_roles(allowed_roles: Iterable[str]):
    allowed = set(allowed_roles)

    def _checker(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in allowed:
            labels = ", ".join(ROLE_LABELS.get(r, r) for r in sorted(allowed))
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Permiso denegado. Esta acción requiere rol: {labels}.",
            )
        return current_user

    return _checker
