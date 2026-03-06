from rest_framework import serializers
from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password

User = get_user_model()


class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = [
            "id", "username", "email", "github_username",
            "target_programs", "preferred_stacks", "onboarding_complete",
        ]
        read_only_fields = ["id"]


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, validators=[validate_password])
    password2 = serializers.CharField(write_only=True)

    class Meta:
        model = User
        fields = ["username", "email", "password", "password2"]

    def validate(self, data):
        if data["password"] != data["password2"]:
            raise serializers.ValidationError({"password": "Passwords do not match."})
        return data

    def create(self, validated_data):
        validated_data.pop("password2")
        user = User.objects.create_user(**validated_data)
        return user


class OnboardingSerializer(serializers.ModelSerializer):
    # github_token is a Python property (Fernet-encrypted); declare it explicitly
    github_token = serializers.CharField(
        write_only=True, allow_blank=True, required=False, max_length=400
    )

    class Meta:
        model = User
        fields = ["target_programs", "preferred_stacks", "github_username", "github_token"]

    def update(self, instance, validated_data):
        token = validated_data.pop("github_token", None)
        instance = super().update(instance, validated_data)
        if token is not None:
            instance.github_token = token   # calls the Fernet setter
            instance.save(update_fields=["_github_token"])
        return instance
