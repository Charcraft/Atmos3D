from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.deps import ROLE_LABELS, ROLE_PERMISSIONS, get_current_user
from app.core.security import create_access_token, hash_password, verify_password
from app.db.database import get_db
from app.db.models import User
from app.schemas.schemas import (
    LoginRequest,
    PasswordChangeRequest,
    TokenResponse,
    UserResponse,
)

router = APIRouter(prefix="/auth", tags=["Autenticación (RF-10)"])


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = (
        db.query(User)
        .filter(or_(User.username == payload.username.strip(), User.email == payload.username.strip()))
        .first()
    )
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Usuario o contraseña incorrectos.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cuenta desactivada. Contacta al administrador.",
        )

    token = create_access_token({"sub": str(user.id), "role": user.role, "username": user.username})
    return TokenResponse(
        access_token=token,
        user=UserResponse.model_validate(user),
        permissions=ROLE_PERMISSIONS.get(user.role, []),
    )


@router.get("/me")
def me(current_user: User = Depends(get_current_user)):
    return {
        "user": UserResponse.model_validate(current_user),
        "role_label": ROLE_LABELS.get(current_user.role, current_user.role),
        "permissions": ROLE_PERMISSIONS.get(current_user.role, []),
    }


@router.post("/logout")
def logout(current_user: User = Depends(get_current_user)):
    return {"message": f"Sesión cerrada correctamente para {current_user.username}."}


@router.post("/change-password")
def change_password(
    payload: PasswordChangeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(status_code=400, detail="La contraseña actual no coincide.")
    current_user.password_hash = hash_password(payload.new_password)
    db.commit()
    return {"message": "Contraseña actualizada correctamente."}
