from app.memory.embedding_service import EmbeddingService


def test_stub_embedding_is_normalized() -> None:
    class Settings:
        llm_api_key = ""

    service = EmbeddingService(Settings())
    vector = service._stub_embedding("sample text")
    assert len(vector) == 1536
    magnitude = sum(value * value for value in vector) ** 0.5
    assert 0.99 <= magnitude <= 1.01
    service.close()
