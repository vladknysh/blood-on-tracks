class Post < ApplicationRecord
  belongs_to :user
  has_many :likes

  # Filled by with_details, so a list needs one query and no user objects.
  attribute :username, :string
  attribute :like_count, :integer, default: 0

  normalizes :body, with: ->(body) { body.strip }

  validates :body, presence: true, length: { maximum: 500 }

  scope :with_details, -> {
    joins(:user).select(
      :id, :body, :created_at, "users.username",
      "(SELECT count(*) FROM likes WHERE likes.post_id = posts.id) AS like_count"
    )
  }
  scope :newest, -> { order(created_at: :desc, id: :desc).limit(20) }

  def as_json(*)
    { id:, body:, created_at:, author: username, like_count: }
  end

  # False when this user already liked the post.
  def like_by(user_id)
    Like.insert({ user_id:, post_id: id }, returning: :post_id).any?
  end
end
