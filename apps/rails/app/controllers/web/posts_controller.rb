class Web::PostsController < Web::BaseController
  def index
    @posts = Post.with_details.newest
  end

  def show
    # Digits only: Active Record would read "12abc" as 12.
    @post = Post.with_details.find(params[:id][/\A\d+\z/])
  end

  def new
    @post = Post.new
  end

  def create
    @post = Post.new(post_params)
    @post.user = User.find_by(username: @post.username)

    if @post.save
      redirect_to web_post_path(@post), status: :see_other
    else
      render :new, status: :unprocessable_content
    end
  end

  private

  def post_params
    params.expect(post: %i[username body])
  end
end
