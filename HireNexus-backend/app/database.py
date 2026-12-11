from pymongo import AsyncMongoClient
from app.core.config import settings

client: AsyncMongoClient | None = None
database = None


async def connect_to_mongo() -> None:
    global client, database

    client = AsyncMongoClient(settings.mongodb_url)
    await client.admin.command("ping")
    database = client[settings.database_name]
    print("Connected to MongoDB successfully.")


async def close_mongo_connection() -> None:
    global client, database

    if client is not None:
        await client.close()
        client = None
        database = None
        print("MongoDB connection closed.")


def get_database():
    if database is None:
        raise RuntimeError("Database is not connected.")
    return database

